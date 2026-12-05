"""本物の Git 履歴で、main 取込みの dispatch / stale guard / 二親 commit を検証する。"""

import base64
import gzip
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import textwrap
import unittest

ROOT = Path(__file__).resolve().parents[2]
HELPER = ROOT / 'scripts/cdx-develop.sh'
WORKFLOW = ROOT / '.github/workflows/cdx-develop.yml'


def workflow_step(name, role='develop'):
    """Workflow が実行する shell block 自体を fixture repository へ適用する。"""
    workflow = ROOT / '.github/workflows' / f'cdx-{role}.yml'
    step = workflow.read_text().split('      - name: ' + name + '\n', 1)[1]
    block = step.split('        run: |\n', 1)[1].split('\n      - name:', 1)[0]
    return textwrap.dedent(block)


class MainMergePublicationTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='cdx-main-merge-')
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.origin = self.directory / 'origin.git'
        self.task = self.directory / 'task'
        self.calls = self.directory / 'calls.jsonl'
        self.env = {
            **os.environ,
            'GIT_AUTHOR_NAME': 'Fixture', 'GIT_AUTHOR_EMAIL': 'fixture@example.invalid',
            'GIT_COMMITTER_NAME': 'Fixture', 'GIT_COMMITTER_EMAIL': 'fixture@example.invalid',
            'GH_REPO': 'acme/demo', 'BASE_BRANCH': 'main', 'BRANCH_NAME': 'feature/task',
            'APP_SLUG': 'gachakra-cdx-develop', 'COMMIT_MESSAGE': 'Merge latest main',
            'CREATE_PULL_REQUEST': 'false', 'PR_TITLE': '', 'GH_TOKEN': 'fixture-token',
            'GITHUB_OUTPUT': str(self.directory / 'output'),
        }
        fake = self.directory / 'gh'
        fake.write_text('#!/usr/bin/env python3\nimport json,sys\n'
                        f'with open({str(self.calls)!r}, "a") as f:\n'
                        '    args = sys.argv[1:]\n'
                        '    if args[:2] == ["workflow", "run"]:\n'
                        '        assert args[3:] == ["--ref", "main", "--repo", "github.com/gachakra/next-cq-usecase-to-ui-state-architecture", "--json"]\n'
                        '        fields = json.load(sys.stdin)\n'
                        '        args = args[:5] + [item for key, value in fields.items() for item in ("-f", key + "=" + value)]\n'
                        '    f.write(json.dumps(args) + "\\n")\n')
        fake.chmod(0o755)
        scanner = self.directory / 'gitleaks'
        shutil.copyfile(ROOT / 'tests/scripts/fixtures/fake_gitleaks.py', scanner)
        scanner.chmod(0o755)
        self.env['PATH'] = str(self.directory) + os.pathsep + self.env['PATH']
        event = self.directory / 'event.json'
        event.write_text(json.dumps({'inputs': {
            'commit_message': 'Merge latest main',
            'pull_request_title': '',
            'patch_gzip_base64': 'fixture',
            'patch_sha256': 'a' * 64,
        }}))
        self.env['GITHUB_EVENT_PATH'] = str(event)
        self.git(self.directory, 'init', '--bare', '--initial-branch=main', str(self.origin))
        self.git(self.directory, 'init', '--initial-branch=main', str(self.task))
        (self.task / 'base.txt').write_text('base\n')
        self.commit(self.task, 'Base')
        self.git(self.task, 'remote', 'add', 'origin', str(self.origin))
        self.git(self.task, 'push', 'origin', 'main')
        self.git(self.task, 'switch', '-c', 'feature/task')
        (self.task / 'feature.txt').write_text('feature\n')
        self.commit(self.task, 'Feature')
        self.source = self.git(self.task, 'rev-parse', 'HEAD')
        self.git(self.task, 'push', 'origin', 'feature/task')
        self.git(self.task, 'switch', 'main')
        (self.task / 'main.txt').write_text('main\n')
        self.commit(self.task, 'Main advancement')
        self.main = self.git(self.task, 'rev-parse', 'HEAD')
        self.git(self.task, 'push', 'origin', 'main')
        self.git(self.task, 'switch', 'feature/task')
        self.git(self.task, 'fetch', 'origin')
        self.git(self.task, 'merge', '--no-commit', '--no-ff', 'origin/main')
        self.tree = self.git(self.task, 'write-tree')
        self.env.update(SOURCE_SHA=self.source, MERGE_MAIN_SHA=self.main, EXPECTED_TREE_SHA=self.tree)

    def git(self, directory, *args):
        result = subprocess.run(['git', *args], cwd=directory, env=self.env, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout.strip()

    def commit(self, directory, message):
        self.git(directory, 'add', '-A')
        self.git(directory, 'commit', '-m', message)

    def invoke(self, command, directory, **env):
        return subprocess.run(['bash', '-c', command], cwd=directory, env={**self.env, **env}, text=True, capture_output=True)

    def runner(self):
        directory = self.directory / 'runner'
        self.git(self.directory, 'clone', str(self.origin), str(directory))
        return directory

    def prepare(self, runner, **env):
        return self.invoke(workflow_step('Prepare target branch'), runner, **env)

    def test_helper_dispatches_resolved_tree_and_preserves_real_index(self):
        before = self.git(self.task, 'write-tree')
        (self.task / 'unstaged.txt').write_text('resolved untracked content\n')
        self.git(self.task, 'remote', 'set-url', 'origin', 'https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture.git')
        result = subprocess.run(['bash', str(HELPER), 'feature/task', 'Merge latest main',
                                 '--ref', 'main', '--merge-main-sha', self.main],
                                cwd=self.task, env=self.env, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        calls = [json.loads(line) for line in self.calls.read_text().splitlines()]
        dispatch = calls[-1]
        self.assertEqual(dispatch[dispatch.index('--ref') + 1], 'main')
        self.assertIn('merge_main_sha=' + self.main, dispatch)
        submitted_tree = next(arg.split('=', 1)[1] for arg in dispatch if arg.startswith('expected_tree_sha='))
        self.assertNotEqual(submitted_tree, self.tree)
        # The candidate tree must not be left in the task's object database.
        absent = subprocess.run(['git', 'cat-file', '-e', submitted_tree],
                                cwd=self.task, env=self.env, capture_output=True)
        self.assertNotEqual(absent.returncode, 0)
        self.assertEqual(self.git(self.task, 'write-tree'), before)
        encoded = next(arg.split('=', 1)[1] for arg in dispatch
                       if arg.startswith('patch_gzip_base64='))
        patch = gzip.decompress(base64.b64decode(encoded, validate=True))
        runner = self.runner()
        self.git(runner, 'checkout', '--detach', self.source)
        subprocess.run(['git', 'apply', '--binary', '--index', '-'],
                       cwd=runner, env=self.env, input=patch, check=True)
        self.assertEqual(self.git(runner, 'write-tree'), submitted_tree)
        self.assertEqual((runner / 'unstaged.txt').read_text(), 'resolved untracked content\n')

    def test_attribution_opt_in_in_resolved_main_merge(self):
        self.git(self.task, 'remote', 'set-url', 'origin',
                 'https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture.git')
        for role in ('develop', 'design'):
            with self.subTest(role=role):
                self.calls.unlink(missing_ok=True)
                before = self.git(self.task, 'write-tree')
                result = subprocess.run(
                    ['bash', str(ROOT / 'scripts' / f'cdx-{role}.sh'),
                     'feature/task', 'Merge latest main', '--merge-main-sha', self.main,
                     '--co-author'], cwd=self.task, env=self.env, capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                dispatch = [json.loads(line) for line in self.calls.read_text().splitlines()][-1]
                self.assertIn('co_author=true', dispatch)
                self.assertIn('expected_tree_sha=' + before, dispatch)
                self.assertIn('merge_main_sha=' + self.main, dispatch)
                self.assertEqual(self.git(self.task, 'write-tree'), before)

    def test_helper_refuses_silent_flattening_or_wrong_merge_head(self):
        for args in ([], ['--merge-main-sha', self.source], ['--merge-main-sha', self.main, '--base', 'develop']):
            result = subprocess.run(['bash', str(HELPER), 'feature/task', 'Merge', *args], cwd=self.task,
                                    env=self.env, text=True, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            if self.calls.exists():
                self.assertTrue(all(json.loads(line)[0] == 'auth' for line in self.calls.read_text().splitlines()))

    def test_sparse_checkout_is_refused_in_resolved_merge(self):
        # Set the effective configuration in an existing resolved merge.
        self.git(self.task, 'config', 'core.sparseCheckout', 'true')
        for role in ('develop', 'design'):
            with self.subTest(role=role):
                self.calls.unlink(missing_ok=True)
                result = subprocess.run(
                    ['bash', str(ROOT / 'scripts' / f'cdx-{role}.sh'),
                     'feature/task', 'Merge', '--merge-main-sha', self.main],
                    cwd=self.task, env=self.env, capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('Sparse checkout', result.stderr)
                self.assertEqual([json.loads(line) for line in self.calls.read_text().splitlines()],
                                 [['auth', 'status']])

    def test_resolved_merge_refuses_external_index(self):
        alternate = self.task / "alternate-index"
        import shutil
        shutil.copyfile(self.task / ".git/index", alternate)
        original = (self.task / ".git/index").read_bytes()
        for role in ("develop", "design"):
            with self.subTest(role=role):
                self.calls.unlink(missing_ok=True)
                result = subprocess.run(
                    ["bash", str(ROOT / "scripts" / f"cdx-{role}.sh"),
                     "feature/task", "Merge", "--merge-main-sha", self.main],
                    cwd=self.task, env={**self.env, "GIT_INDEX_FILE": str(alternate)},
                    capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("custom Git checkout or index", result.stderr)
                self.assertFalse(self.calls.exists())
                self.assertEqual((self.task / ".git/index").read_bytes(), original)

    def test_helper_refuses_unresolved_index(self):
        blob = self.git(self.task, 'rev-parse', self.source + ':base.txt')
        subprocess.run(['git', 'update-index', '--index-info'], cwd=self.task, env=self.env,
                       input=f'0 {"0" * 40}\tbase.txt\n100644 {blob} 1\tbase.txt\n', text=True, check=True)
        result = subprocess.run(['bash', str(HELPER), 'feature/task', 'Merge', '--merge-main-sha', self.main],
                                cwd=self.task, env=self.env, capture_output=True)
        self.assertNotEqual(result.returncode, 0)

    def test_workflow_keeps_exact_main_and_target_guards(self):
        runner = self.runner()
        result = self.prepare(runner, MERGE_MAIN_SHA=self.source)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Main moved', result.stderr)
        result = self.prepare(runner, SOURCE_SHA=self.main)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('already includes', result.stderr)
        self.git(self.task, 'merge', '--abort')
        (self.task / 'later.txt').write_text('concurrent feature change\n')
        self.commit(self.task, 'Concurrent change')
        self.git(self.task, 'push', 'origin', 'feature/task')
        result = self.prepare(runner)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('Target branch moved', result.stderr)

    def test_normal_mode_still_rejects_a_source_behind_main(self):
        result = self.prepare(self.runner(), MERGE_MAIN_SHA='')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('not based on origin/main', result.stderr)

    def test_workflow_rejects_incomplete_merge_input_before_git_writes(self):
        for env in ({'BASE_BRANCH': 'develop'}, {'EXPECTED_TREE_SHA': ''},
                    {'MERGE_MAIN_SHA': 'bad'}):
            result = self.invoke(workflow_step('Validate inputs and Develop Bot identity'), self.task, **env)
            self.assertNotEqual(result.returncode, 0)

    def test_commit_rejects_wrong_tree_before_publish(self):
        runner = self.runner()
        self.assertEqual(self.prepare(runner).returncode, 0)
        result = self.invoke(workflow_step('Commit and push'), runner)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.git(self.origin, 'rev-parse', 'feature/task'), self.source)

    def test_normal_commit_requires_exact_tree_and_preserves_single_parent(self):
        for role in ('develop', 'design'):
            with self.subTest(role=role):
                runner = self.directory / ('runner-' + role)
                self.git(self.directory, 'clone', str(self.origin), str(runner))
                self.git(runner, 'switch', '--create', 'feature/task', self.source)
                (runner / 'new.txt').write_text('ordinary change\n')
                self.git(runner, 'add', '-A')
                tree = self.git(runner, 'write-tree')
                command = workflow_step('Commit and push', role)
                refused = self.invoke(command, runner, MERGE_MAIN_SHA='', EXPECTED_TREE_SHA='a' * 40)
                self.assertNotEqual(refused.returncode, 0)
                self.assertEqual(self.git(runner, 'rev-parse', 'HEAD'), self.source)
                self.assertEqual(self.git(self.origin, 'rev-parse', 'feature/task'), self.source)
                result = self.invoke(command, runner, MERGE_MAIN_SHA='', EXPECTED_TREE_SHA=tree)
                self.assertEqual(result.returncode, 0, result.stderr)
                published = self.git(self.origin, 'rev-parse', 'feature/task')
                self.assertEqual(self.git(self.origin, 'show', '-s', '--format=%P', published), self.source)
                self.assertEqual(self.git(self.origin, 'rev-parse', published + '^{tree}'), tree)
                self.git(self.origin, 'update-ref', 'refs/heads/feature/task', self.source, published)

    def test_commit_tree_is_checked_again_before_push(self):
        for role in ('develop', 'design'):
            with self.subTest(role=role):
                runner = self.directory / ('hook-runner-' + role)
                self.git(self.directory, 'clone', str(self.origin), str(runner))
                self.git(runner, 'switch', '--create', 'feature/task', self.source)
                (runner / 'new.txt').write_text('ordinary change\n')
                self.git(runner, 'add', '-A')
                tree = self.git(runner, 'write-tree')
                # A local synthetic hook changes the staged result after the
                # pre-commit check. The final publication check must stop it.
                hook = runner / '.git/hooks/pre-commit'
                hook.write_text('#!/bin/sh\nprintf "fixture extra\\n" > extra.txt\n'
                                'git add extra.txt\n')
                hook.chmod(0o755)
                result = self.invoke(workflow_step('Commit and push', role),
                                     runner, MERGE_MAIN_SHA='', EXPECTED_TREE_SHA=tree)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('Commit tree or parent identity', result.stderr)
                self.assertEqual(self.git(self.origin, 'rev-parse', 'feature/task'), self.source)

    def test_publish_retains_exact_resolved_tree_and_two_ordered_parents(self):
        runner = self.runner()
        self.assertEqual(self.prepare(runner).returncode, 0)
        (runner / 'main.txt').write_text('main\n')
        self.git(runner, 'add', '-A')
        result = self.invoke(workflow_step('Commit and push'), runner)
        self.assertEqual(result.returncode, 0, result.stderr)
        published = self.git(self.origin, 'rev-parse', 'feature/task')
        self.assertEqual(self.git(self.origin, 'show', '-s', '--format=%P', published), self.source + ' ' + self.main)
        self.assertEqual(self.git(self.origin, 'rev-parse', published + '^{tree}'), self.tree)
        self.assertEqual(self.git(runner, 'status', '--porcelain'), '')


if __name__ == '__main__':
    unittest.main()
