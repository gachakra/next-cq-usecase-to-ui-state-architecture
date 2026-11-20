# Coding Rules for Agents — Next.js / React / TypeScript

## Scope and precedence

These rules govern code newly written or materially changed in this repository. They support readable, traceable implementation and do **not** select an application architecture, state management mechanism, dependency-injection model, domain decomposition or future refactoring plan.

Product requirements and supplied UI references specify observable behavior; this document specifies how to write and review implementation code. Follow `AGENTS.md` for role, communication, authorization and security rules; `DESIGN.md` for UI/UX; `docs/agent/codex-orchestration.md` for coordination and review. Preserve the existing Next.js App Router conventions and framework-reserved filenames.

Do not mass-rename, reformat or refactor unrelated files merely to apply these conventions. If a rule conflicts with an existing documented contract, Next.js/React runtime behavior or demonstrated code semantics, disclose the conflict, explain alternatives and obtain an appropriate scope decision rather than silently rewriting the design.

## 1. Dependency visibility and imports

- Prefer explicit imports for React, Next.js, third-party packages, components and project modules. Do not hide a dependency merely to shorten imports.
- Use `import type` for type-only dependencies when the type is not required as a runtime value.
- Import from the closest meaningful owned module. Avoid giant barrel files that conceal implementation origins, make dependency cycles difficult to see or expand runtime import graphs. A small intentional public boundary is permitted.
- Follow Next.js conventions for framework files such as `page.tsx`, `layout.tsx`, `loading.tsx`, `route.ts` and `error.tsx`; these names take priority over any generic file-naming preference.
- Respect the `'use client'` boundary, server-only imports, serializable props and request-specific state. Do not move a module across server/client boundaries purely to simplify imports.

## 2. Names and file responsibility

- Give names enough context that a reader can identify the subject, operation and purpose without opening every call site. Within a scope that handles multiple operations, distinguish them explicitly; avoid vague `data`, `result` or `isLoading` names when their meaning is ambiguous.
- Name UI models by their purpose and actual usage, rather than assuming that each Domain object must have a corresponding ViewModel.
- For a file primarily defining a named class, interface or type, prefer `PascalCase.ts` matching that exported concept. For a non-component function-primary module, prefer `camelCase.ts` matching its primary function. React component modules may use `PascalCase.tsx`; follow existing local conventions when they differ.
- Do not force a one-export-per-file rule. Prefer **one coherent responsibility per file**; related private helpers may remain alongside a primary responsibility.
- Avoid putting unrelated state ownership, transport, formatting, navigation and domain behavior into a single module solely to reduce file count. Split only where a meaningful responsibility boundary exists.
- Do not invent generic `utils`, `hooks` or `services` dumping grounds. Place a function or hook with the feature or responsibility it actually serves. Hooks themselves are not prohibited, and hook extraction is not mandatory.

## 3. TypeScript contracts and named values

- Preserve meaningful types across module boundaries; avoid `any`, unsafe assertions and casts that bypass a known contract merely to satisfy a compiler.
- Use named interfaces/types when they carry a meaningful reusable contract. Do not introduce aliases or input objects that only wrap an isolated function argument without adding meaning; choose parameter shape by readability and call-site needs.
- For stable, named sets of runtime values, consider an `as const` object and corresponding literal-union type, e.g.:

```ts
export const DisplayMode = {
  Compact: 'compact',
  Comfortable: 'comfortable',
} as const

export type DisplayMode = typeof DisplayMode[keyof typeof DisplayMode]
```

- This is a representation preference **when a named set is actually needed**, not a requirement to create a new abstraction for every string or a prohibition on suitable TypeScript alternatives. Avoid scattering meaningful magic strings where a shared named value improves semantics.
- When behavior naturally belongs to a named concept, a discoverable `Concept.operation()` may be clearer than an arbitrary standalone helper. Do not convert existing application orchestration into a static utility namespace or assume all operations should be class methods.
- Keep transport-facing contracts separate from UI display fixtures when the real API contract exists; do not infer an endpoint or DTO shape from preview JSON.

## 4. React and Next.js state, effects and UI semantics

- Derive renderable information from its existing source when it has no independent meaning. Avoid copying a server snapshot, derived UI value or request outcome into additional state without a reason and a clear update/lifetime contract.
- Distinguish local editing drafts, user interaction state and server-derived data. Treat state lifetime, key identity, SSR/hydration and concurrent requests as explicit design questions when relevant.
- Follow React's state/effect model. Do not add an Effect to perform work that belongs directly in an event handler or to maintain redundant derived state; use Effects for synchronization with external systems where appropriate.
- Respect hooks' invocation rules and server/client constraints. Use browser globals only where they are actually available.
- Navigation uses the semantics of links; actions use buttons. Preserve accessible names, focus management, keyboard behavior and loading/empty/error/retry behavior described in the product reference.
- Prefer straightforward working vertical slices. Do not insert generic lifecycle machinery, abstractions or packages in anticipation of hypothetical future features.

## 5. Code shape and readability

- Favor conceptual clarity, IDE discoverability and readable diffs over minimal line count or an arbitrary number of files.
- Use consistent **2-space indentation** for ordinary TypeScript/TSX/JS/JSON blocks; align multiline expressions to make nesting and meaning apparent, without enforcing an unrelated formatter's exact continuation layout.
- Separate substantial conceptual units with blank lines. Do not insert blank lines mechanically at the start of every function, class, JSX element or short callback.
- In new or materially edited TypeScript/JavaScript, prefer braces around `if`/`else if`/`else` bodies, even for short guards. Do not run a repository-wide curly-brace rewrite as part of unrelated changes.
- Keep a simple short ternary on one line when readable; otherwise split the condition and branches. For long compound conditions, put independent `&&`/`||` conditions on separate lines without altering short-circuit semantics.
- Break long parameter/argument lists and method chains where it helps scanning. Do not mechanically split every short property access, JSX expression, import, array or schema chain.
- Favor explicit return-object shape and meaningful property grouping when useful. Avoid reshuffling object properties whose order is semantically significant, or expanding every compact object.
- For TSX/JSX, format attributes for readability; prefer one attribute per line for complex props, callbacks, conditionals or long elements. Do **not** mechanically rewrite element content, JSX whitespace or markup in a way that changes text nodes, accessible names or layout.
- For CSS, short declarations may remain compact. Preserve selectors and cascade behavior; don't change formatting tools or project-wide styles without purpose.

## 6. Comments, JSDoc and TSDoc

Explanation comments and JSDoc/TSDoc prose default to **Japanese** under `AGENTS.md`. Keep identifiers, public API names and established technical terms in their actual form.

- Document non-obvious intent, responsibility, input/output semantics, invariant, errors, side effects, state lifetime, concurrency and server/client constraints when they matter.
- Public or architectural contracts deserve more explanation than a trivially local helper when their intended meaning is not evident from their signature.
- Use a multiline JSDoc form, including for a one-sentence explanation:

```ts
/**
 * 表示用の入力から空白だけのタイトルを除外する。
 */
```

- Do not add `@param` or `@returns` merely to repeat TypeScript types. Describe normalization, exceptional cases, sentinel values or side effects when they are not obvious.
- Comments explaining why an apparently unusual decision exists are more valuable than paraphrases of the implementation. Don't add comments just to meet a comment-count target.
- Keep existing relevant documentation in sync when changing a contract. Do not rewrite unrelated files just to translate existing comments.

## 7. Formatting and verification boundaries

- Before formatting, identify the exact files in the authorized task. Run formatters and auto-fix tools on those paths, not recursively across an unrelated working tree.
- Do not autoformat ignored files, generated output, untracked personal files or another agent's edits simply because they share a suffix or directory.
- Treat `.editorconfig`, `eslint.config.mjs` and existing scripts as the source for *currently automated* enforcement. A prose formatting preference is not evidence that ESLint checks it.
- Do not add a formatter, linter rule, repository-wide migration or CI requirement as part of routine feature work without reviewing existing code and consequences.
- After changes, verify affected types, lint, tests, build and relevant browser behavior as warranted. Report what **actually ran**, what was skipped and why; do not infer runtime success from source review.
- Prefer measured performance or bundle data when considering code splitting, lazy loading or tree-shaking. For small internal modules, correctness, semantic ownership and readability take priority over hypothetical micro-optimizations.

## 8. Changes and review

- Preserve unrelated work and PR scope, including other agents' uncommitted changes. Implement a coherent increment; review the resulting diff before publication.
- If existing practice and a proposed rule differ, explain whether this task requires a new convention or only a localized edit. Avoid an incidental repository-wide style migration.
- GitHub PR descriptions, issue/PR comments and reviews default to **Japanese**; PR titles and commit messages use **English**, as defined in `AGENTS.md`. This file does not change Bot identity, workflow permissions or merge policy.
