"""Design review helper の workflow revision 選択と COMMENT 専用 dispatch を確認する。"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]
HELPER = ROOT / 'scripts/cdx-design-review.sh'


class DesignReviewDispatchTest(unittest.TestCase):

    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix='cdx-design-review-')
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.calls = self.directory / 'calls.jsonl'
        subprocess.run(["git", "init", "-q", str(self.directory)], check=True)
        subprocess.run(["git", "remote", "add", "origin", "https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture.git"], cwd=self.directory, check=True)
        fake = self.directory / 'gh'
        fake.write_text('#!/usr/bin/env python3\nimport json,os,sys\n'
                        'args = sys.argv[1:]\n'
                        "if args[:2] == [\"workflow\", \"run\"]:\n"
                        "    assert args[3:] == [\"--ref\", \"main\", \"--repo\", \"github.com/gachakra/next-cq-usecase-to-ui-state-architecture\", \"--json\"], args\n"
                        "    fields = json.load(sys.stdin)\n"
                        "    args = args[:5] + [item for key, value in fields.items() for item in (\"-f\", key + \"=\" + value)]\n"
                        'with open(os.environ["TEST_CALLS"], "a") as f: '
                        'f.write(json.dumps(args) + "\\n")\n'
                        'if sys.argv[1:] == ["auth", "status"]: '
                        'sys.exit(int(os.environ.get("TEST_AUTH_STATUS", "0")))\n'
                        'sys.exit(int(os.environ.get("TEST_DISPATCH_STATUS", "0")))\n')
        fake.chmod(0o755)
        scanner = self.directory / "gitleaks"
        shutil.copyfile(ROOT / "tests/scripts/fixtures/fake_gitleaks.py", scanner)
        scanner.chmod(0o755)
        self.env = {**os.environ, 'PATH': str(self.directory) + os.pathsep + os.environ['PATH'],
                    'TEST_CALLS': str(self.calls), 'TEST_AUTH_STATUS': '0', 'TEST_DISPATCH_STATUS': '0'}

    def invoke(self, *args, body='', **env):
        self.calls.unlink(missing_ok=True)
        return subprocess.run(['bash', str(HELPER), *args], input=body, text=True,
                              cwd=self.directory, env={**self.env, **env}, capture_output=True)

    def recorded(self):
        return [json.loads(line) for line in self.calls.read_text().splitlines()] if self.calls.exists() else []

    def expected(self, body, ref='main', operation='review', review_id=''):
        return [['auth', 'status'], ['workflow', 'run', 'cdx-design.yml', '--ref', ref,
                '-f', 'operation=' + operation, '-f', 'pull_request_number=55',
                '-f', 'review_id=' + review_id, '-f', 'review_body=' + body]]

    def test_default_ref_and_literal_body(self):
        body = '日本語 `literal` $(unchanged)\nline 2'
        self.assertEqual(self.invoke('55', body).returncode, 0)
        self.assertEqual(self.recorded(), self.expected(body))

    def test_explicit_ref_and_stdin_preserve_body(self):
        body = 'line 1\nline 2\n\n'
        self.assertEqual(self.invoke('55', '--ref', 'main', body=body).returncode, 0)
        self.assertEqual(self.recorded(), self.expected(body, ref='main'))

    def test_review_update_accepts_both_option_orders(self):
        for options in (['--ref', 'main', '--review-id', '123'],
                        ['--review-id', '123', '--ref', 'main']):
            with self.subTest(options=options):
                self.assertEqual(self.invoke('55', *options, 'updated').returncode, 0)
                self.assertEqual(self.recorded(), self.expected(
                    'updated', ref='main', operation='update-review', review_id='123'))

    def test_non_main_workflow_ref_is_refused_before_authentication(self):
        self.assertEqual(self.invoke('55', '--ref', 'feature/untrusted', 'body').returncode, 64)
        self.assertEqual(self.recorded(), [])

    def test_invalid_arguments_never_authenticate_or_dispatch(self):
        for args in (['0', 'body'], ['55', '--ref'], ['55', '--ref', 'bad ref', 'body'],
                     ['55', '--review-id', '0', 'body'], ['55', '--approve', 'body'],
                     ['55', 'one', 'two'], ['55', '   ']):
            with self.subTest(args=args):
                self.assertEqual(self.invoke(*args).returncode, 64)
                self.assertEqual(self.recorded(), [])

    def test_authentication_and_dispatch_failures_do_not_fall_back(self):
        for env, calls in (({'TEST_AUTH_STATUS': '1'}, 1), ({'TEST_DISPATCH_STATUS': '1'}, 2)):
            with self.subTest(env=env):
                self.assertNotEqual(self.invoke('55', 'body', **env).returncode, 0)
                self.assertEqual(len(self.recorded()), calls)
                self.assertTrue(all(call[0] in ('auth', 'workflow') for call in self.recorded()))


if __name__ == '__main__':
    unittest.main()
