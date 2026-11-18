"""同じ workflow ref / 公開先 branch からの Bot publication と SHA guard を検証する。"""

import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest


ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ('cdx-develop.yml', 'cdx-design.yml')


def prepare_step(workflow):
    """テスト用の再実装ではなく、実際に Actions が実行する shell を利用する。"""
    step = (ROOT / '.github/workflows' / workflow).read_text().split(
        '      - name: Prepare target branch\n', 1)[1]
    return textwrap.dedent(step.split('        run: |\n', 1)[1].split('\n      - name:', 1)[0])


class PublicationCheckoutTest(unittest.TestCase):

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='cdx-publish-checkout-')
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.origin = self.directory / 'origin.git'
        self.task = self.directory / 'task'
        self.env = {
            **os.environ,
            'GIT_AUTHOR_NAME': 'Fixture', 'GIT_AUTHOR_EMAIL': 'fixture@example.invalid',
            'GIT_COMMITTER_NAME': 'Fixture', 'GIT_COMMITTER_EMAIL': 'fixture@example.invalid',
            'GH_REPO': 'acme/demo', 'BASE_BRANCH': 'main', 'BRANCH_NAME': 'feature/task',
            'MERGE_MAIN_SHA': '',
        }
        fake = self.directory / 'gh'
        fake.write_text('#!/usr/bin/env bash\nexit 0\n')
        fake.chmod(0o755)
        self.env['PATH'] = str(self.directory) + os.pathsep + self.env['PATH']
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
        self.env['SOURCE_SHA'] = self.source
        self.git(self.task, 'push', 'origin', 'feature/task')

    def git(self, directory, *args):
        result = subprocess.run(['git', *args], cwd=directory, env=self.env,
                                text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout.strip()

    def commit(self, directory, message):
        self.git(directory, 'add', '-A')
        self.git(directory, 'commit', '-m', message)

    def runner(self, workflow, checkout_target=True):
        directory = self.directory / workflow
        self.git(self.directory, 'clone', str(self.origin), str(directory))
        if checkout_target:
            self.git(directory, 'switch', '--track', 'origin/feature/task')
        return directory

    def prepare(self, workflow, runner):
        return subprocess.run(['bash', '-c', prepare_step(workflow)], cwd=runner,
                              env=self.env, text=True, capture_output=True)

    def test_matching_checked_out_target_is_reused(self):
        for workflow in WORKFLOWS:
            with self.subTest(workflow=workflow):
                runner = self.runner(workflow)
                result = self.prepare(workflow, runner)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.git(runner, 'rev-parse', 'HEAD'), self.source)
                self.assertEqual(self.git(runner, 'symbolic-ref', '--short', 'HEAD'), 'feature/task')
                self.assertEqual(self.git(runner, 'rev-parse', '--abbrev-ref', '@{upstream}'),
                                 'origin/feature/task')
                self.assertEqual(self.git(runner, 'status', '--porcelain'), '')

    def test_different_checkout_creates_target(self):
        for workflow in WORKFLOWS:
            with self.subTest(workflow=workflow):
                runner = self.runner(workflow, checkout_target=False)
                result = self.prepare(workflow, runner)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.git(runner, 'rev-parse', 'HEAD'), self.source)

    def test_remote_movement_is_rejected_before_reusing_checkout(self):
        runners = {workflow: self.runner(workflow) for workflow in WORKFLOWS}
        (self.task / 'later.txt').write_text('concurrent change\n')
        self.commit(self.task, 'Concurrent update')
        self.git(self.task, 'push', 'origin', 'feature/task')
        for workflow, runner in runners.items():
            with self.subTest(workflow=workflow):
                result = self.prepare(workflow, runner)
                self.assertEqual(result.returncode, 66, result.stderr)
                self.assertIn('Target branch moved', result.stderr)
                self.assertEqual(self.git(runner, 'rev-parse', 'HEAD'), self.source)

    def test_mismatching_local_target_is_rejected_without_reset(self):
        for workflow in WORKFLOWS:
            with self.subTest(workflow=workflow):
                runner = self.runner(workflow)
                (runner / 'local.txt').write_text('unexpected local commit\n')
                self.commit(runner, 'Local update')
                local_sha = self.git(runner, 'rev-parse', 'HEAD')
                result = self.prepare(workflow, runner)
                self.assertEqual(result.returncode, 66, result.stderr)
                self.assertIn('Local target branch does not match', result.stderr)
                self.assertEqual(self.git(runner, 'rev-parse', 'HEAD'), local_sha)
                self.assertEqual(self.git(self.origin, 'rev-parse', 'feature/task'), self.source)


if __name__ == '__main__':
    unittest.main()
