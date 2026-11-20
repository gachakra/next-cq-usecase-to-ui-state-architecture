# Codex Coordination — Next.js Repository

## Operating model

The Coordinator owns task decomposition and coordination; Developer, Reviewer and Designer supply independent assessments. Role boundaries and product requirements are distinct from decisions about application architecture.

### Before work

1. Read `AGENTS.md`, this file and relevant local agent TOML.
2. Inspect the actual checkout/worktree, branch, dirty files, latest remote/base, PR and existing changes. Disclose observed checkout and preflight results in the first status report; do not assume the current folder equals the repository.
3. Identify the product parity evidence available and missing. Product requirements and design belong to the user/reference, not to agent guesses.
4. Assign specific files and a bounded responsibility to each agent. Avoid concurrent edits to the same TSX file.
5. Provide the Developer with product requirements, relevant UI reference evidence and current runtime constraints. Ask for architecture decisions supported by this application and its actual requirements.

### Typical task

- Developer implements a focused increment, tests it and supplies a fixed commit/HEAD summary.
- Designer independently checks visual parity, usability and accessibility when relevant, using a real browser when available.
- Reviewer independently checks correctness, regressions, server/client boundary and security at a fixed target SHA. Reviewer tests in an isolated clone/worktree only when authorized.
- Coordinator resolves overlap, escalates important architecture/product decisions and reports evidence/limitations. No automatic merge.

Small tasks do not require every specialist agent. Do not make agreement artificial or use another agent's conclusion as the only validation.

### Publication

- Consultation-only: no GitHub mutation.
- Developer code publication: `scripts/cdx-develop.sh`, `scripts/cdx-develop-pr.sh` and associated dedicated `cdx-develop.yml` workflow.
- Designer code publication: `scripts/cdx-design.sh`, `scripts/cdx-design-pr.sh` and `cdx-design.yml`. Protected paths include agent configuration, workflow definitions, scripts and operation instructions.
- Reviewer feedback: `scripts/cdx-review.sh` using `cdx-review.yml`, COMMENT review only. No independent code publication.
  Before publishing, check the latest PR HEAD **once**. If it has advanced, examine the changes since the reviewed SHA and their implications. When a small change can be adequately validated, independently verify it in an isolated environment and explicitly use the new SHA as the reviewed revision. When changes are substantial, cannot be verified within scope, or commits keep arriving, publish the existing revision-scoped COMMENT review and disclose that later commits were not evaluated. **Do not chase a moving HEAD indefinitely or treat an unverified change as reviewed.** Never mutate the shared checkout or existing reviewed target as part of this check.
  For a new review, specify the exact evaluated full commit SHA: `bash scripts/cdx-review.sh <PR_NUMBER> --reviewed-sha <REVIEWED_SHA> "<REVIEW_BODY>"`. Concurrent docs, images, or code commits do not block publication of a COMMENT review against that older SHA while it remains in the PR history. The workflow records the observed newer HEAD and explicitly states that later changes have not been reviewed. A removed revision is rejected. Updates via `--review-id` only edit the existing review body and do not rebind its revision.
- Publication authorization must be scoped to a task/PR. Explicit handoff for implementation does not automatically authorize other tasks or merges.
- On a failed workflow, inspect the failure and report it. Do not bypass with a different identity or weaker validation.
- Report the resulting PR/commit direct URLs, fixed target SHAs, actual verification and any remaining uncertainty.

### Evolution of the implementation

Keep working increments in Git commits. As additional requirements emerge, evaluate whether the current division of responsibilities and dependencies remains appropriate. Compare alternatives using reproducible behavior, code, runtime evidence and maintainability. Preserve product behavior across changes; no particular state-management or architectural pattern is a predetermined destination.
