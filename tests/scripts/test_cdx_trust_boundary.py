"""Check the parsed privileged job contract, not YAML source substrings.

Ruby's standard YAML library (Psych) is required for these offline tests.
Neither a PR CI pass nor a parsed environment name proves live enforcement.
"""
import json
from pathlib import Path
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
PRIVILEGED_JOBS = {
    "develop": {
        "verify-develop-bot": "inputs.operation == 'verify-identity'",
        "apply-development": "inputs.operation == 'development'",
        "manage-pull-request": "(inputs.operation == 'create' || inputs.operation == 'update-title' || inputs.operation == 'update-body' || inputs.operation == 'ready-for-review' || inputs.operation == 'convert-to-draft' || inputs.operation == 'close' || inputs.operation == 'reopen')",
        "post-pr-comment": "(inputs.operation == 'comment' || inputs.operation == 'update-comment' || inputs.operation == 'delete-comment')",
    },
    "design": {
        "verify-design-bot": "inputs.operation == 'verify-identity'",
        "apply-development": "inputs.operation == 'development'",
        "manage-pull-request": "(inputs.operation == 'create' || inputs.operation == 'update-title' || inputs.operation == 'update-body' || inputs.operation == 'ready-for-review' || inputs.operation == 'convert-to-draft' || inputs.operation == 'update-branch' || inputs.operation == 'close' || inputs.operation == 'reopen')",
        "post-design-review": "(inputs.operation == 'review' || inputs.operation == 'update-review')",
        "post-pr-comment": "(inputs.operation == 'comment' || inputs.operation == 'update-comment' || inputs.operation == 'delete-comment')",
    },
    "review": {
        "verify-review-bot": "inputs.surface == 'verify-identity'",
        "post-review": "inputs.surface == 'review' && (inputs.review_operation == 'create' || inputs.review_operation == 'update')",
        "manage-pr-comment": "inputs.surface == 'comment' && (inputs.comment_operation == 'create' || inputs.comment_operation == 'update' || inputs.comment_operation == 'delete')",
    },
}


def token_permissions(role, job):
    """Exact requested permission set; optional values remain expressions."""
    if job == "apply-development":
        return {
            "permission-contents": "write",
            "permission-pull-requests": "${{ inputs.create_pull_request && 'write' || '' }}",
        }
    if job == "manage-pull-request":
        write_operations = [
            "inputs.operation == 'ready-for-review'",
            "inputs.operation == 'convert-to-draft'",
        ]
        if role == "design":
            write_operations.append("inputs.operation == 'update-branch'")
        return {
            "permission-pull-requests": "write",
            "permission-contents": (
                "${{ inputs.operation == 'create' && 'read' || ("
                + " || ".join(write_operations) + ") && 'write' || '' }}"
            ),
        }
    if job.startswith("verify-"):
        return {"permission-pull-requests" if role == "review"
                else "permission-contents": "read"}
    return {"permission-pull-requests": "write"}


def parse_workflow(text):
    # Use a real YAML parser without installing a new third-party dependency.
    # We read only jobs; YAML 1.1's interpretation of the key "on" is immaterial.
    result = subprocess.run(
        ["ruby", "-ryaml", "-rjson", "-e",
         "puts JSON.generate(YAML.safe_load(STDIN.read, aliases: false))"],
        input=text, text=True, capture_output=True, check=True, timeout=30,
    )
    return json.loads(result.stdout)


def workflow(role):
    return parse_workflow(
        (ROOT / ".github/workflows" / f"cdx-{role}.yml").read_text()
    )


class TrustBoundaryTests(unittest.TestCase):
    def test_each_app_token_job_has_the_exact_public_main_owner_gate(self):
        for role, expected_jobs in PRIVILEGED_JOBS.items():
            document = workflow(role)
            self.assertEqual(document.get("permissions"), {})
            privileged = {}
            for name, job in document["jobs"].items():
                token_steps = [
                    step for step in job["steps"]
                    if step.get("uses", "").startswith("actions/create-github-app-token@")
                ]
                if token_steps:
                    privileged[name] = job
                    with self.subTest(role=role, job=name):
                        self.assertEqual(len(token_steps), 1)
                        self.assertEqual(job.get("environment"), f"cdx-{role}-privileged")
                        self.assertEqual(
                            token_steps[0]["with"]["private-key"],
                            "${{ secrets.CDX_" + role.upper() + "_PRIVILEGED_PRIVATE_KEY_V1 }}",
                        )
                        self.assertEqual(token_steps[0]["with"], {
                            "client-id": "${{ vars.CDX_" + role.upper() + "_CLIENT_ID }}",
                            "private-key": "${{ secrets.CDX_" + role.upper() + "_PRIVILEGED_PRIVATE_KEY_V1 }}",
                            "owner": "${{ github.repository_owner }}",
                            "repositories": "${{ github.event.repository.name }}",
                            **token_permissions(role, name),
                        })
                        clauses = (
                            "github.event_name == 'workflow_dispatch'",
                            "(github.repository_id == '1359386446' || github.repository_id == '1462897664')",
                            "github.repository_owner_id == '12749677'",
                            "github.event.repository.visibility == 'public'",
                            "github.ref == 'refs/heads/main'",
                            "github.ref_protected == true",
                            f"github.workflow_ref == format('{{0}}/.github/workflows/cdx-{role}.yml@refs/heads/main', github.repository)",
                            "github.actor_id == '12749677'",
                            "github.actor == 'gachakra'",
                            "github.triggering_actor == 'gachakra'",
                            "github.run_attempt == '1'",
                            expected_jobs[name],
                        )
                        self.assertEqual(" ".join(job["if"].split()), " && ".join(clauses))
            self.assertEqual(set(privileged), set(expected_jobs))
            self.assertNotIn(f"secrets.CDX_{role.upper()}_PRIVATE_KEY",
                             json.dumps(document))

    def test_pull_request_ci_has_no_app_token_or_environment(self):
        for role in PRIVILEGED_JOBS:
            document = workflow(role)
            for name, job in document["jobs"].items():
                if name in PRIVILEGED_JOBS[role]:
                    continue
                with self.subTest(role=role, job=name):
                    self.assertEqual(name, "verify-dispatch-helper")
                    self.assertIn("github.event_name == 'pull_request'", job["if"])
                    self.assertEqual(job.get("permissions"), {"contents": "read"})
                    self.assertNotIn("environment", job)
                    self.assertNotIn("secrets.", json.dumps(job))
                    self.assertNotIn("create-github-app-token@", json.dumps(job))
                    checkout = [
                        step for step in job["steps"]
                        if step.get("uses", "").startswith("actions/checkout@")
                    ]
                    self.assertEqual(len(checkout), 1)
                    self.assertIs(checkout[0]["with"]["persist-credentials"], False)

    def test_yaml_scalar_continuation_is_not_an_environment_name_match(self):
        doc = parse_workflow("jobs:\n  sample:\n    environment: expected\n      extra\n")
        self.assertNotEqual(doc["jobs"]["sample"]["environment"], "expected")


if __name__ == "__main__":
    unittest.main()
