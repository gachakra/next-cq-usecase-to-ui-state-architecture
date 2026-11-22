# Next.js Repository Agent Instructions

## Purpose and source of requirements

This repository implements the Michi travel-planning product with **Next.js App Router, React and TypeScript**. The product's observable behavior, content, visual identity and accessibility requirements are defined by the supplied product specifications, UI reference packages and user decisions.

**Product reference is not an implementation template.** Its screenshots, static HTML/CSS, artwork and fixture projections define what users should see or be able to do; they do not prescribe component boundaries, server/client ownership, data access, state management, directory layout or application architecture.

Choose the initial implementation based on concrete requirements, the Next.js/React runtime model and demonstrated trade-offs. Favor a small, working vertical slice and introduce abstractions or dependencies when their responsibilities are justified. Do not assume a preselected architectural pattern or a future refactoring roadmap.

When new requirements justify revisiting the design, preserve working behavior and compare concrete alternatives using the actual code, tests and runtime constraints. Record evidence and trade-offs, not a predetermined conclusion.

If a feature's product contract or integration boundary is missing, report the gap. Do not invent backend APIs, validation rules or product behavior, or treat display fixtures as transport DTOs.

## Agent responsibilities

- Root **Coordinator**: scope and steps, worktree preflight, task-based delegation, coordination and evidence.
- **Developer**: Next app behavior, React/TSX, server/client interactions, tests; independent technical judgment.
- **Reviewer**: independent fixed-SHA review without modifying review target.
- **Designer**: visual/interaction parity, TSX/CSS, accessibility, and browser checks; coordinate code edits.
- Analyst is not an automatic subagent. Spawn only if the user explicitly requests it.

Specific role configuration lives under `.codex/agents/`. Operational boundaries are in `docs/agent/codex-orchestration.md`. Visual goals and responsibilities are in `DESIGN.md`.

**Coordinator preflight reporting is mandatory:** before implementation or resumption, the Coordinator must use the exact first-report headings, labels and sequence specified in `docs/agent/codex-orchestration.md`, including the actual worktree path, branch, HEAD, sync and dirty state. Implementing subagents check their own checkout and report relevant facts internally to the Coordinator rather than repeating the full user-facing template. Do not publish personal absolute paths to GitHub.

## Communication language

- **User-facing Codex conversations are in Japanese by default:** questions, progress updates, implementation explanations, design discussions, handoffs and final reports. This includes Coordinator, Developer, Reviewer and Designer when addressing the user.
- **Source-code comments and explanatory JSDoc/TSDoc are in Japanese by default.** Keep code identifiers, types, API names and standard technical terms in their original language. Do not translate existing unrelated comments merely for uniformity.
- **GitHub communication is in Japanese by default:** PR descriptions, issue and PR conversation comments, and published review bodies. **PR titles and commit messages use English.** Technical commands, log output, existing identifiers and quoted external references may retain their original language. Do not rewrite existing historical comments solely to change their language.
- Internal agent-to-agent working messages may use whichever language is most effective, but a final user-facing synthesis follows the Japanese rule.

## Coding and verification

Use TypeScript, React, the Next.js App Router and explicit imports. Respect server-only vs client-safe modules, serialization boundaries and SSR/hydration semantics. Keep UI-form drafts distinct from server snapshots; do not duplicate existing display state without an independent meaning. Avoid premature generic architecture.

Before editing implementation code, **read the relevant portions of** [`docs/agent/coding-rules.md`](docs/agent/coding-rules.md), rather than relying only on this summary. Its conventions cover naming, responsibility, TSX/JSX continuation indent, control-flow braces, multiline expressions, comments and task-scoped formatting. They apply to new or materially changed code; they do not prescribe application architecture or authorize unrelated refactors. Before publication and review, inspect the affected diff for those conventions; CI lint success is not proof that IntelliJ-specific formatting rules were applied. When a formatter is appropriate, consider targeted IntelliJ CLI formatting even for a single file if available; otherwise use a scoped alternative and report limitations. Apply the exact-file scope, unrelated-change protection and post-format diff checks from the Coding Rules. Do not turn stylistic disagreement into an architectural requirement.

For every work request: examine the current checkout, branch, dirty state, latest base, relevant PR and affected files before editing. Run relevant format/lint/typecheck/tests/build when available; report exact successful and skipped checks. Never claim browser validation unless actually performed. Do not modify unrelated user changes or override other agents' work.

## GitHub and security

- A consultation-only instruction is read-only: no GitHub review/comment/commit/PR changes.
- Developer/Designer Bot publication requires explicit task/PR-scoped permission and the dedicated repo `scripts/cdx-*` → GitHub Actions workflow. Do not substitute a personal token or another Bot identity on failure. Main merges require explicit user direction and must use a **merge commit**, never squash or rebase merge. Do not delete branches without explicit permission.
- Reviewer cannot publish code, merge or alter reviewed branches; can perform independent verification in an authorized isolated checkout.
- Do not inspect or disclose `.env`, real Action Secrets, GitHub App private keys, installation tokens, or credentials. Public names are enough to configure workflows.
- Do not include personal absolute local paths, raw session logs or secrets in GitHub commits, comments, PR bodies or artifacts.
- Treat README wording and structure changes as user-approved only within a specifically requested scope; otherwise ask before modifying README.

## Pull request description and progress records

A PR description documents **purpose, design rationale, scope, acceptance criteria and enduring decisions or limitations**. Do not rewrite the description merely because a commit was pushed, a workflow completed, a review was requested or received, a finding was fixed, or another round of verification finished. Temporary status such as "awaiting review", "latest HEAD SHA", "tests passing on current HEAD", "currently draft" or "not yet tested" must not become a continuously maintained PR-body checklist.

- Edit the description only when the PR's purpose, intended behavior, scope, acceptance criteria or durable constraints materially change, or to correct an inaccurate enduring statement.
- GitHub PR state and Checks are the canonical surfaces for Draft/Ready/Merged and CI status; reviews own reviewer findings and conclusions.
- Record significant implementation or verification milestones **when useful**, with the relevant commit SHA, in a PR conversation comment or review. Routine progress updates do not require a GitHub comment.
- Link to an existing review or conversation record from the PR description only when it materially helps readers; avoid duplicating temporary status in the description.
- This rule applies both at PR creation and on subsequent PR-body updates. It does not prohibit editing the body to repair an outdated statement or document a lasting design decision.

GitHub Bot roles and credentials are scoped to this repository's existing Actions configuration and operating permissions.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
