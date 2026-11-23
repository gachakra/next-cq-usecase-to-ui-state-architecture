# Codex Coordination — Next.js Repository

## Purpose and authority

This document governs collaboration among a root Codex Coordinator and task-scoped Developer, Reviewer and Designer agents. The goal is independent technical judgment, meaningful review, and reliable handoff with minimal unnecessary coordination and repeated investigation—not maximizing agent count or review cycles.

[`AGENTS.md`](../../AGENTS.md) controls repository-wide conduct and security. [`DESIGN.md`](../../DESIGN.md) owns product visual and interaction guidance. Product specifications, UI reference packages, user decisions and actual runtime behavior establish feature requirements. **This coordination document does not prescribe application architecture, component boundaries, state-management libraries or a future migration path.** Agent operational rules must not turn display fixtures into backend contracts.

The Coordinator may delegate implementation and review, but does not acquire another agent's GitHub identity or invent a specialist's independent findings. Analyst is not an automatic subagent; start one only at the user's explicit request.

## Checkout preflight and first user-facing report

Before starting or resuming implementation, modification or ordinary development validation, the Coordinator examines the **actual checkout** rather than assuming that the client-visible folder is the repository. Check the worktree root (`git rev-parse --show-toplevel`), branch or detached HEAD, full commit SHA, tracked and untracked changes, the intended PR's remote HEAD, the latest known `main`, and any existing work. A worktree and a separate clone are not interchangeable: identify the actual environment and whether the user can access it locally.

The Coordinator **must include the following heading, labels and order in its first user-facing status report**, with observed values rather than placeholders:

```text
Implementation preflight:
- Worktree: <actual absolute checkout path; local/remote environment when relevant>
- Branch: <branch name or detached HEAD>
- HEAD: <full commit SHA>
- Sync: <PR/remote HEAD comparison and latest main integration, or deliberate base and reason>
- Uncommitted changes: <none or summary, including untracked files>
- Chat title: <current title, suggested title if change unavailable, or preserved user title>
```

For a resumed task, use `Implementation resumption preflight:`. Report the state **before** editing; do not mislabel later modifications as pre-existing changes. If a value cannot be verified, keep its field and state `not verified` with the reason. If remote data has not been refreshed, say when it was last checked. Report synchronization again after performing it.

The absolute path is shared **only in the private user/agent execution conversation**, not in GitHub PRs, comments, reviews, commit messages or artifacts. If the checkout is in a cloud or sandbox environment unavailable to the user's local SourceTree, say so rather than implying it is a local folder.

Developer and an implementing Designer must independently inspect their own actual checkout before editing, and report branch/SHA, dirty state and any conflict to the Coordinator. They need **not** each issue the complete user-facing template. The Coordinator owns the consolidated user report and must know the actual editing checkout; if a delegate works in a different worktree, preserve its location internally and provide it to the user on request or when necessary to locate the changes. Reviewer instead reports its fixed reviewed SHA, isolation and actual verification environment; it does not need a user-facing absolute-path report.

### Safe synchronization and applying updated rules

For ordinary development, compare local and remote branch/HEAD and confirm that the work branch incorporates the current fetched `main`, unless the task expressly specifies another baseline. Merely fetching `main` does **not** incorporate it. Use ancestry checks, and do not repeat a merge that is already incorporated.

If remote has moved, examine branch divergence, user changes and untracked files before a safe fast-forward or authorized integration. Do not reset, force-push, rebase or change another agent's checkout to bypass conflicts. Report blockers and choices. Use only the relevant authorized publication/integration operation; a developer's access does not grant a Designer's protected-path permissions. For an explicitly fixed-revision experiment or isolated review, preserve the specified baseline and disclose why it differs from `main`.

**Updating a checkout does not automatically refresh an already running agent's instructions.** After incorporating `main`, identify changes to `AGENTS.md`, relevant `docs/agent/` documents, agent configuration, product references and other task-owned rules. Re-read affected portions **from the integrated revision**, and tell active delegates which relevant rules changed. Each affected agent verifies its own updated instructions. Do not mechanically reread unrelated entire repositories or modify a reviewer's fixed-SHA target.

## Agent chat titles

When the client permits and the user has not chosen a title, use `[Role] #PR-number Short task`: `[Coord]`, `[Dev]`, `[Rev]`, `[Des]`, `[Ana]` or `[Arch]`. Example: `[Coord] #8 Plan List UI`, `[Rev] #8 Plan List Review`. With no PR number, use role plus task; for multiple PRs, list the relevant numbers. Do not repeatedly rename for minor progress. Never overwrite a user-set title. If title changes are unavailable, report a suggested title without claiming to have changed it or inventing a tool to do so.

## Roles and independent judgment

| Role | Responsibility | Boundary |
|---|---|---|
| Coordinator | Scope, preflight and user-facing reporting, task decomposition, delegation, coordination, evidence and final handoff | Does not fabricate independent review or claim arbitrary Bot publication authority |
| Developer | Next.js App Router / React / TypeScript behavior, component and server/client responsibilities, data access integration, tests and documentation coherence | Does not assume unsupported contracts or silently adopt another agent's judgment |
| Reviewer | Independent correctness, runtime boundary, hydration, serialization, state ownership, security, regression, tests and product-contract evaluation | Never edits review target or publishes application code |
| Designer | Product UI/UX, accessibility, visual/interaction parity, semantic TSX/HTML, CSS and browser observation | Does not unilaterally alter authorization, validation, backend contracts or application meaning |

Designer is governed by `DESIGN.md`. All specialists may raise justified concerns outside their main scope; disagreement must be substantive, not manufactured to simulate independent consensus.

## Consultation, implementation and user authorization

**Consultation-only is a separate operation:** a request only for a proposal, assessment, design opinion or read-only review does not authorize source edits, local commits, GitHub PR creation/updates, comments, review submissions, push, merge or automatic adoption of a proposal. Invoke only requested roles. Independent design analysis should precede cross-agent sharing of conclusions when unbiased initial evaluations matter.

For implementation work, the Coordinator determines a bounded increment, identifies relevant product evidence and missing requirements, and assigns non-overlapping edits:

1. Decide whether product/UI design is the main unresolved problem. When it is, Designer can assess the current UI and propose choices first; do not enforce Developer-first ordering on every task. Static references or hypotheses are not claims of browser observation.
2. Developer implements and validates a focused increment. Designer may implement approved presentation changes; coordinate ownership of the same TSX/CSS files and changes to behavior.
3. Reviewer independently examines a **specified commit SHA**. On visual tasks Designer also checks usability and accessibility when appropriate.
4. Route actionable findings to the responsible implementer. Verify fixes and re-review the affected scope, preserving independently reached judgments.
5. Coordinator summarizes decisions, verification, unresolved objections and next actions. Important product/architecture decisions and scope changes return to the user for judgment. **No automatic merge.**

Small tasks do not require every specialist. A request that explicitly delegates implementation through publication and review in one task may authorize that full sequence **only within the stated task/PR/operations**, using the repository's established publication paths. A generic request to consult or to implement locally is not automatic permission to push. No delegation silently authorizes another PR, different task, secret access, elevated sandbox privileges, PR approval or merge.

### Automatic Ready for review at the first reviewable deliverable

For ordinary development tasks, **once the first reviewable deliverable (implementation, documentation, configuration, or concrete design proposal) is published to the associated PR and the Coordinator judges that a Reviewer can meaningfully evaluate it, the Coordinator must convert the Draft PR to Ready for review without requesting another user approval**. A published design/document proposal can be Ready before implementation. Unresolved questions alone do not require Draft. Draft remains appropriate for preliminary discussion while no concrete reviewable proposal exists. **Ready means initial review can begin**, not that findings, final review, or merge decisions are finished.

- Verify the task-associated PR, branch, and exact HEAD SHA; the published reviewable deliverable; checks performed and not performed for this scope; and the purpose, review questions and unresolved issues conveyed by the PR. Application tests/builds are not universal Ready prerequisites for document/design-only PRs.
- The Coordinator owns the lifecycle decision, not Reviewer/Designer. Use the task-authorized Developer Bot `ready-for-review` operation via `scripts/cdx-develop-pr.sh` and `.github/workflows/cdx-develop.yml`. Preserve the workflow's identity, permission, task association and expected PR head ref/SHA guards. Do not bypass a failed operation with another identity.
- Keep Draft and report why when there is no reviewable result yet, a serious missing prerequisite or external decision actually blocks review, or the user explicitly instructs Draft retention. Unresolved topics meant to be judged in review are not Draft blockers. Disclose unavailable validation instead of inventing successful checks.
- After Ready, retain Ready through normal review feedback, fixes, re-review and discussion. Consider `convert-to-draft` only when significant changes or missing prerequisites mean the PR ceases to be meaningfully reviewable; explain the reason.
- Ready is not new authority to commit/push or a substitute for explicit task/PR publication authorization. **Never automatically APPROVE or merge.** In the final user report state the actual Ready transition result and its target HEAD SHA.

Consultation-only work remains read-only and never triggers PR lifecycle operations. Explicit user instructions to keep a PR Draft take precedence. A workflow failure or ref/SHA mismatch must be reported rather than treated as a successful transition.

## Reviewer isolation and validation environment

Read-only means **the review target and shared working checkout remain unchanged**, not that a reviewer can never write temporary test output. A reviewer must not change an existing reviewed branch, shared checkout HEAD/index/working tree, or remote application code; using `git merge`, `git pull`, `git switch`, `git reset` or a supposedly harmless fast-forward in the shared review target is prohibited.

1. Identify the PR, intended base and complete review target SHA; do not treat a moving branch name as the target.
2. Use an independently authorized clone pinned to the SHA, or a safe isolated detached-HEAD worktree if the commit is already locally available and the shared repository will not be disturbed. Review from source and tests, not solely Developer's summary.
3. Run applicable checks (e.g. `npm ci`, lint, typecheck, tests, build, focused reproductions, browser inspection) **inside that isolated environment** when allowed and justified by risk. Record actual commands, environment, target SHA and skipped checks.
4. Temporary outputs may be created and cleaned within that isolation; never alter the existing checkout or branch to make review easier. A detached worktree can still modify shared Git metadata: use it only if permitted and safe.
5. Report inability to create isolation, missing tools, approval denial or incomplete validation as limitations. Do not bypass sandbox or other permissions using alternate credentials or identities.

For a given client, sandbox, approval and test configuration, known localhost bind restrictions (for example `listen EPERM`) should not prompt repeated identical failed test runs. A browser view does not establish that a Node HTTP listener can bind. If a test requires greater privileges, describe the exact command, environment, previous failure and expanded authority, then request the applicable approval **before** execution. Permission to run package scripts outside a sandbox executes package code beyond a narrow network allowance. If approval is unavailable or denied, report the test as unverified rather than claiming success. Do not generalize one environment's failure to unrelated environments.

### Review publication and moving HEAD

A normal explicitly requested public PR review includes **one** final COMMENT review via the designated Reviewer Bot helper when authorized; even a clean review records its scope and result. Consultation-only or a direction not to publish prohibits that review. Never use a different identity to work around a failed helper.

The Reviewer validates a fixed SHA and discusses findings/fixes within agent threads while the task is ongoing. Just before posting, check the latest PR HEAD **once**. If HEAD advanced, inspect the intervening changes. A small, verifiable change may be independently checked and reported as a newly reviewed SHA; for substantial, uncertain or repeatedly moving changes, publish the valid earlier SHA review and explicitly exclude later commits. Do not chase a moving HEAD indefinitely, or declare unverified changes reviewed.

For a new review use:

```bash
bash scripts/cdx-review.sh <PR_NUMBER> --reviewed-sha <FULL_REVIEWED_SHA> "<REVIEW_BODY>"
```

The published review must identify the exact evaluated SHA, scope, checks, findings/response, unresolved risks and limitations. GitHub review publication is **not** permission to push code. A reviewed SHA remaining in PR history can support a revision-scoped review after a subsequent push; if that revision is no longer in the PR or the identity cannot be verified, do not post falsely. Amend an existing review only using supported `--review-id` semantics, without pretending the reviewed revision changed. Confirm the actual posted URL and identity. If publication fails, report failure and preserve the local findings without bypassing protections.

A task can end with a **hold report** when blockers, missing authority or unverified changes prevent final evaluation. Escalate significant risks promptly without requiring every intermediate exchange to become a GitHub comment.

## Focused investigation and efficient delegation

When relevant files, symbols and change boundaries are known, start there. Do not make a full-repository scan or an Explorer subagent a required default step. Use the built-in `explorer` only if bounded independent code exploration is useful; specify the question, entry points, expected evidence and a read-only scope. Avoid new permanent agent configurations or monitoring hooks without demonstrated need.

Share confirmed file/entry-point pointers and missing information, **not complete raw exploration transcripts**, with the implementer. The implementer checks contracts and touched sources directly; Reviewer independently validates conclusions. Measure efficiency at the **whole-task** level (Coordinator plus specialists, elapsed time, user interventions and correctness), not by suppressing useful reviews or claiming precise token savings without measurement. Do not auto-spawn Analyst for measurement.

### Staged tool output

Before requesting a large result, identify the evidence needed. Fetch concise metadata first when sufficient: PR/commit SHA, status, tree, author, changed files, checks and URLs. Request focused paths, hunks or failing log segments next; fetch full content when a decision genuinely requires it. Separate **the size fetched by a tool** from **the amount displayed to the model**. Do not reissue a remote request when the same available result can answer the question. Truncated output is **not** a complete review: retrieve missing necessary portions or mark them unverified.

These are efficiency defaults, not hard caps on tool calls, validation, code reading or reasoning. Security, correctness and evidence completeness take precedence.

## Early review and final candidate validation

Keep **review timing** separate from **final verification**:

1. **Early review (intermediate SHA):** Independently check changed behavior, contracts, dependencies, state boundaries, error/concurrency/security and regressions. Static review can be useful early; run additional tests/browser checks when risk requires.
2. **Final candidate (fixed SHA/tree):** Developer reports what was actually tested. Reviewer evaluates at a fixed target in an authorized isolated environment and independently chooses checks appropriate to scope and risk. Developer's passing tests do not automatically replace Reviewer validation.
3. **Updated candidate:** Compare the earlier and newer diff, dependencies, fixtures, configuration and environment before reusing earlier evidence. State precisely which revision each result supports. Run more tests when changes are material.
4. **Handoff:** Distinguish early findings from final conclusions, and successful checks from unverified ones. Never infer a test passed from static code or a screenshot from markup.

No arbitrary full-suite retry limit exists. Avoid repeating the same full suite before the candidate stabilizes when focused checks suffice, but perform broad verification whenever the risk warrants it.

## Designer edit scope and browser evidence

The Designer can change approved semantic HTML, React TSX markup, CSS, layouts, accessible labels and presentational component composition. Developer coordinates server/client decisions, application behavior, state ownership, data contracts, authorization and validation. Since React TSX may contain both presentation and behavior, **file ownership alone does not establish semantic ownership**: coordinate edits in overlapping TSX files, and do not silently alter user-visible contracts.

When UX decisions themselves are the task, Designer may assess and propose first; no automatic extra stage is needed for simple visual fixes. Observe desktop and narrow layouts, keyboard/focus, long content, overflow, loading, empty, error and recovery states when applicable and a browser is available. Separate real browser evidence from code inspection or visual predictions.

## GitHub publication, merge and security

An agent's chat role and GitHub publication identity are separate. The repository uses dedicated helpers and GitHub Actions workflows; do not supply GitHub App private keys to agents or switch to a personal token as a fallback.

| Role | Approved route | Limits |
|---|---|---|
| Developer | `scripts/cdx-develop.sh`, `scripts/cdx-develop-pr.sh` → `cdx-develop.yml` | Task/PR-scoped publication approval; no arbitrary main write |
| Designer | `scripts/cdx-design.sh`, `scripts/cdx-design-pr.sh` → `cdx-design.yml` | Task/PR-scoped approval; protected agent/workflow/script paths stay protected |
| Reviewer | `scripts/cdx-review.sh` → `cdx-review.yml` | COMMENT review only; no code publication |

Consultation-only entails **no local commit and no remote write**. Approved implementation can use local commits for coherent increments; **Commit/Push to GitHub requires the relevant user-granted task/PR authorization and supported Bot workflow**. Do not treat consultation, authorization to edit locally, or workflow success as permission for another PR, scope, operation or identity. Do not promote a Developer or Designer permission into Reviewer code-push access. When a workflow fails, inspect and disclose the actual error.

Merge into `main` requires explicit user instruction and must use a **merge commit** preserving the branch history; **never Squash Merge or Rebase Merge**, and do not delete feature branches without explicit direction. Where the API requires a merge method, specify `merge` rather than accepting a default. The presence of a UI button or permissive repository setting is **not** policy authorization. A PR becoming reviewable or passing CI does not authorize merge.

Do not inspect or publish real `.env` contents, credentials, GitHub App keys, tokens, secrets, raw session logs, private environment identifiers or personal absolute worktree paths. Before publication, inspect the actual proposed diff/new files, commit messages and text to be posted. Test success or `git diff --check` alone is not a secret scan. Use relative paths and anonymized labels in public evidence. If sensitive information was exposed, stop propagation and report the location and scope; do not force-rewrite history or delete branches without direction.

Keep the PR body for enduring purpose, product scope, acceptance criteria, design rationale and limitations, **not** a continuously rewritten progress log. GitHub PR state and checks represent Draft/Ready/Merged and CI; reviews record review findings. Substantial milestones may be linked in conversation comments when useful, with exact SHA. Do not copy an entire private preflight into a PR.

## Records, handoff and continuity

Keep three records distinct:

1. **Agent thread:** working hypotheses, ongoing investigation, interim review discussions and coordination.
2. **PR conversation / review:** significant decisions, evidence, unresolved concerns and final (or hold) review results against exact revisions. Do not create a comment for each internal reply.
3. **Repository documentation:** durable rules and accepted contracts; a temporary handoff is not automatically an authoritative specification.

Agent TOML files describe roles, not guaranteed cross-session memory. A restarted agent must inspect the current checkout, rules and task context again. Do not treat the old conversation's cached instructions as updated merely because Git changed.

The Coordinator's final report should identify PR/commit URLs, actual publication identity where relevant, tested SHA/tree, commands and browser checks genuinely performed, each specialist's independent findings, decisions and revisions made, unresolved disagreement, blocked steps and questions requiring user judgment. Verify that expected Reviewer Bot review publication occurred; if not, explain why without implying success. A push, CI pass or PR state change is not by itself completion of a task whose scope includes review and handoff.

For future architectural changes, preserve behavior and consider alternatives based on the working Next.js/React product, actual requirements and measurable trade-offs. Operational rules do not choose those alternatives in advance.
