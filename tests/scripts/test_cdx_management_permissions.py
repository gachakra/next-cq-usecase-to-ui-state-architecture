"""管理操作ごとの App token scope と credential 発行前の入力検証を守る。"""

import ast
from pathlib import Path
import re
import unittest


ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ('cdx-develop.yml', 'cdx-design.yml')


def management_job(workflow):
    return (ROOT / '.github/workflows' / workflow).read_text().split(
        '  manage-pull-request:\n', 1)[1].split('\n  post-', 1)[0]


def contents_scope(job, operation):
    """この scope expression が使う equality / and / or のみを評価する。"""
    expression = re.search(r'permission-contents: \$\{\{ (.+) \}\}', job).group(1)
    expression = expression.replace('inputs.operation', 'operation').replace('&&', 'and').replace('||', 'or')
    tree = ast.parse(expression, mode='eval')
    allowed = (ast.Expression, ast.BoolOp, ast.Compare, ast.Constant, ast.Name, ast.Load, ast.And, ast.Or, ast.Eq)
    if any(not isinstance(node, allowed) for node in ast.walk(tree)):
        raise AssertionError('Unexpected permission expression syntax')
    return eval(compile(tree, '<workflow permission>', 'eval'), {'__builtins__': {}}, {'operation': operation})


class ManagementPermissionsTest(unittest.TestCase):

    def test_contents_permissions_are_scoped_to_the_named_operations(self):
        for workflow in WORKFLOWS:
            job = management_job(workflow)
            for operation in ('create', 'update-title', 'update-body', 'ready-for-review',
                              'convert-to-draft', 'update-branch', 'close', 'reopen', 'merge', 'unknown'):
                with self.subTest(workflow=workflow, operation=operation):
                    expected = {'create': 'read', 'ready-for-review': 'write', 'convert-to-draft': 'write', 'update-branch': 'write'}.get(operation, '') if workflow == 'cdx-design.yml' else {'create': 'read', 'ready-for-review': 'write', 'convert-to-draft': 'write'}.get(operation, '')
                    self.assertEqual(contents_scope(job, operation), expected)
            self.assertIn('permission-pull-requests: write', job)

    def test_non_secret_validation_precedes_app_token_issuance(self):
        for workflow in WORKFLOWS:
            with self.subTest(workflow=workflow):
                job = management_job(workflow)
                self.assertLess(job.index('Validate management inputs before issuing credentials'),
                                job.index('uses: actions/create-github-app-token@'))
                self.assertIn('--validate-only', job)
                self.assertIn('BRANCH_READ_TOKEN: ${{ github.token }}', job)


if __name__ == '__main__':
    unittest.main()
