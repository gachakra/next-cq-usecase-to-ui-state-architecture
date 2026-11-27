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
- Use **2-space indentation for ordinary nesting** and **an additional 4 spaces for continuation lines** in TypeScript/TSX/JavaScript as configured in `.editorconfig`. An expression continuing after `return (` is a continuation; JSX descendants and object/type members follow their own ordinary nesting. Match the project IDE configuration on changed code; avoid reformatting unrelated files.
- Separate substantial conceptual units with blank lines. Do not insert blank lines mechanically at the start of every function, class, JSX element or short callback.
- For new or materially edited TypeScript/JavaScript, **always use braces for `if` / `else if` / `else` bodies**, including a single `return`, `throw` or call. Put `else` / `else if` and `catch` on a new line after the preceding `}` when formatting affected code. Do not run a repository-wide rewrite or change control-flow semantics.
- Keep a simple short ternary on one line when readable; otherwise split the condition and branches. For long compound conditions, put independent `&&`/`||` conditions on separate lines without altering short-circuit semantics.
- Break long parameter/argument lists and method chains where it helps scanning. Do not mechanically split every short property access, JSX expression, import, array or schema chain.
- Favor explicit return-object shape and meaningful property grouping when useful. Avoid reshuffling object properties whose order is semantically significant, or expanding every compact object.
- For TSX/JSX, format attributes for readability; prefer one attribute per line for complex props, callbacks, conditionals or long elements. Do **not** mechanically rewrite element content, JSX whitespace or markup in a way that changes text nodes, accessible names or layout.
- For CSS, short declarations may remain compact. Preserve selectors and cascade behavior; don't change formatting tools or project-wide styles without purpose.

### Formatting decisions for TypeScript and TSX

These conventions make the repository's IDE output and generated code easier to review. They apply to **new or materially edited code**, not to unrelated legacy files. The `.editorconfig` describes IDE preferences; ESLint does not currently enforce all these choices.

**Ordinary indentation vs continuation:** A function, object literal, type literal, array and JSX element each use 2-space nesting. An expression continued from a preceding line uses 4 additional spaces relative to the start of that line. In particular, JSX returned from a multiline `return (` uses the continuation indent. Do not treat every subsequent JSX descendant as another continuation.

```tsx
export function JourneyHeading() {
  return (
      <section aria-label="旅のつづき">
        <h2>旅のつづき</h2>
      </section>
  )
}
```

This is the intended IntelliJ-formatted layout for the example. The exact line breaks of JSX attributes can also depend on TypeScript/JSX IDE formatting settings; `ij_html_*` properties are **not a guarantee** of TSX formatting. Inspect the actual IDE result before claiming equivalence.

**Function and declaration bodies:** Separate substantial processing phases with blank lines. In a nontrivial function/class/interface with several independently meaningful steps or members, a blank line after the opening brace is permitted to visually separate the body. A blank line can also mark the start of the body after a multiline signature or a typed destructured parameter, even when the body is short. Keep simple declarations and short callbacks compact. Group related short declarations and use a blank line between distinct phases.

**Conditions and ternaries:** A short readable ternary may stay on one line. For a longer ternary, start `?` and `:` on the continuation lines and keep each branch visually distinct. In a compound condition, prefer `&&` / `||` at the start of successive lines. Preserve parenthesization, evaluation order and short-circuit behavior. A single blank line after the opening brace can separate a multiline compound condition from its guarded action, including a single `return` or `throw`. Keep guards with a short condition compact.

```ts
const label = pending ? '読み込み中' : '再試行'

const nextLabel = currentPlan === undefined
    ? '旅行プランを選択'
    : `${currentPlan.title}を開く`

if (scenarioValues.length !== 1
    || !isKnownScenario(scenarioValues[0])
    || attempts.length !== 1) {

  return new Response(null, { status: 400 })
}
```

**Parameters, arguments and call chains:** For three or more positional parameters or arguments, prefer one per line inside the parentheses; with two or fewer, use whichever layout makes the call clear. Break long chains at semantic operation boundaries (`.map`, `.filter`, etc.), not every short access (`plan.id`, `response.ok`) and not between the receiver and its first obvious property solely to increase line count. Avoid mechanical wrapping of long imports or simple inline objects that remain readable.

**JSX attribute layout:** Keep a compact tag with zero/one or a few short ordinary attributes on one line when clear. Prefer multiline attributes for three or more substantial props, event handlers, conditionals, long expressions or components whose responsibilities are difficult to scan. Preserve a manually meaningful first-attribute position where the IDE allows it; do not assume HTML EditorConfig keys determine TSX attribute placement. When an opening tag spans lines, place substantial children on subsequent lines. Preserve text-node whitespace, accessibility attributes, handler semantics, element order and component ownership; do not mechanically reflow inline content.

```tsx
<PlanCard
    plan={plan}
    eager={index === 0}
    heading="h3"
/>
```

**Objects and return shapes:** Object/type-literal members use ordinary 2-space nesting; they are not automatically continuation lines. Align corresponding values on longer multi-property objects only when it aids scanning and matches the IDE's current property-alignment setting; never change evaluation or spread order for visual symmetry. For factory-like returns, define nontrivial operations before returning a concise public shape instead of hiding substantial logic in the returned object.

**Formatting verification:** Review the diff for the conventions above even when lint, tests and build succeed. They are not a substitute for direct style inspection. If IntelliJ or another formatter produces a different result, report the exact construct and tool/settings involved, compare alternatives and agree on a stable rule before expanding enforcement. Do not introduce a new formatter or global auto-fix solely to make one file match.

### Declaration, operation and value-shape spacing

Readable vertical whitespace serves **conceptual boundaries**, not a line-count target. Apply the distinction consistently:

- A substantial named class or interface with multiple meaningful members can separate the opening brace from the first member and separate independently meaningful members with a blank line. A single-member type or compact interface need not acquire one.
- A function or method with multiple phases can use a blank line after the opening brace; a short guard, callback, one-statement function, or a single top-level `try/catch` processing unit does not require one.
- Use blank lines to separate distinct phases such as input normalization, dependency setup, derived values, actions and effects. Separate a final return from setup or validation when it marks a new phase, including in a short provider or hook.
- A named companion object that groups multiple meaningful concept operations may separate methods visually. A named constant set or ordinary object literal is a **value declaration**, not automatically a method collection; do not add an opening blank line to it.
- Keep related short declarations together. Separate unrelated groups and longer independent derived computations. Do not insert blank lines between adjacent JSX attributes or trivial expression branches simply to add whitespace.
- By default, place public functions before the private helpers that support them so readers see the public entry points first. When a module-private class owns an operation and a public hook in the same file only wires it to React, prefer placing the class before the hook. Preserve the initialization order of runtime values and side effects when rearranging declarations.

```ts
export interface PlanRepository {

  findById(id: string): Promise<Plan | null>

  save(plan: Plan): Promise<void>
}

export const DisplayMode = {
  Compact: 'compact',
  Comfortable: 'comfortable',
} as const

export function normalizeSelection(input: string): string {

  const normalized = input.trim()
  const result = normalized.toLowerCase()

  return result
}

export function isEmpty(value: string): boolean {
  return value.length === 0
}
```

For a large page, component or UI orchestration scope with **several genuinely distinct responsibility groups** (e.g. inputs, data dependencies, UI projections, effects/reactions, actions), a section comment may help. If used, format it as `/* ===== Section Name ===== */` with two blank lines before and one after the marker. Section headings are **not** required for every component or hook; they should expose actual responsibility boundaries rather than name each variable. Avoid extra aliases and state copies merely to achieve visual symmetry.

### Naming, call-site shape and API readability

Keep related domain or feature terms discoverable in symbols and filenames. Prefer a meaningful primary export matching the file where it aids navigation: named types/classes `PascalCase.ts`, function-primary helpers `camelCase.ts`, React components `PascalCase.tsx`; framework-reserved files remain exceptions. When naming an application operation, prefer the **subject followed by its operation** where it is natural for the feature and search workflow. Do not introduce such an abstraction solely to satisfy naming style.

- Do not create a named argument object or `XxxInputs` alias solely to avoid two simple positional parameters. Use an object when optional fields, semantic identity or long parameter lists justify it.
- When a call/declaration has **three or more positional arguments or parameters**, prefer placing each on its own line. Two or fewer may also be split for scanability. Keep callbacks or nested arrays readable rather than enforcing a character threshold.
- A long return type can be placed on a continuation line when that improves scanning; it is not a requirement for every return type. The `():` boundary remains evident.
- Favor a meaningful `can...` predicate when operation availability adds a real policy beyond a single existing state. Do not mechanically create `canRefresh = !isLoading` or other aliases with no independent meaning.
- Object/type properties should generally follow **semantic order** (identity and status, related dates, visible form order) instead of arbitrary alphabetic sorting. For React props, preserve grouping that reflects how callers read them. Never reorder fields whose evaluation order, spread overrides or serialization semantics matter.
- A factory or public-facing hook return object should expose a **clear public shape**. Define substantial operations/derived logic before the return instead of embedding implementations inside it; do not add blank lines between every compact returned property.

```ts
function selectPreview(
    plans: readonly Plan[],
    today: string,
    limit: number,
): readonly Plan[] {
  return plans.slice(0, limit)
}

const refresh = async (): Promise<void> => {
  await refreshPlans()
}

return {
  data,
  pending,
  refresh,
}
```

These are readability preferences, **not** a requirement to create particular domain, application, or hook layers.

### Chain, JSX and CSS details

Use line breaks to reveal **operations** and ownership rather than the length of a token. Keep a concise chain together; for a longer chain, break before meaningful steps such as `.filter` / `.map` / `.some`. Keep `plan.visits` and `response.ok` together. For type validation and schema APIs, keep a short type entry (`z.string()`, `z.object(...)`) together; do not split `z` from `.string()` merely to create more lines.

In JSX, the **first attribute and attribute wrapping are separate choices**. A short element with one or two straightforward attributes may remain inline. For a long component or complex conditional/event handler, prefer multiple lines, preserving the order of JSX props. A line-broken opening tag usually places substantive children on following lines, but React JSX text whitespace and adjacent inline elements can change their rendered meaning: preserve them intentionally. Review accessibility labels and real DOM/text after formatting such expressions.

Keep a ternary inside a JSX prop on one line when it is short and easy to read. Consider wrapping when the prop gets long or the branches are easier to scan on separate lines. When wrapping, prefer the standard four-space continuation indent for `?` and `:` relative to the start of the prop.

```tsx
<Link href="/travel-plans">一覧を見る</Link>

<PlanCard
    plan={plan}
    eager={index === 0}
    heading="h3"
/>

<Button label={isPending ? '読み込み中' : '更新'}/>

<StyleSheetManager
    sheet={typeof window === 'undefined'
        ? styleSheet.instance
        : undefined}
    shouldForwardProp={forwardSpinnerProp}
>
  {children}
</StyleSheetManager>
```

Short CSS single-property rules may remain compact. Do not run a general CSS property reorder or selector restructuring as part of formatting; the cascade and specificity must be preserved. Roughly 120 columns is a **wrap consideration, not a hard maximum**. A coherent long import or expression can remain on one line if genuinely easier to read.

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


### When and how to run a formatter

**A formatter may be used proactively whenever it improves the quality and total cost of the authorized edit, even for one file.** Do not require a minimum number of files. When an automatic formatter is appropriate and IntelliJ IDEA's CLI is available, treat its `format.sh` as an **early candidate**, not a mandatory dependency. Compare the work of invoking it, targeted lint fixes, manual corrections and subsequent diff inspection; choose the smallest reliable route. Running it on every edit, on save, or as a global CI gate is **not required**.

Before invocation:

1. Inspect the real worktree, branch, staged/unstaged/untracked state and the **exact file list authorized by the task**. Preserve other users' and agents' changes; use a safe isolated checkout where necessary.
2. Pass explicit affected file paths to IntelliJ CLI, a linter with `--fix`, or another formatter. Do not point a formatter at a broad directory or the whole repository merely because the task touches files there. Managed files are candidates, **not blanket authorization**; explicitly selected new files intended to be committed are also eligible.
3. Exclude ignored/generated artifacts, unrelated untracked personal files, local backups and unrelated hidden directories. An explicitly task-owned dotfile may be formatted when authorized; being hidden alone is neither permission nor prohibition.
4. Confirm the actual available IntelliJ installation/CLI and use its supported flags for that environment (for example, `-allowDefaults` where applicable). On macOS the conventional application path is `/Applications/IntelliJ IDEA.app/Contents/bin/format.sh`, but do not assume it exists in an agent's sandbox. Do not bypass sandbox or permission restrictions to run it.

After invocation, inspect the **actual diff** and ensure only in-scope changes occurred. Where available, run targeted lint/typecheck/tests/build appropriate to the change; targeted `npx eslint <path> --fix` can correct rules ESLint actually enforces, but it cannot reproduce all IntelliJ layout choices. Manual adjustment is still needed for JSX text nodes, attribute placement, property alignment, semantic line breaks and any formatting that would alter runtime behavior. If the formatter is unavailable, unsupported or inappropriate, use carefully scoped manual edits and disclose which formatting checks were not performed.

Do not treat `git ls-files`, a successful formatter exit status, a passing ESLint check or a passing CI job as proof that the finished TSX matches every human-readable convention. Verify the changed code directly. A repository-wide format or new formatter/auto-fix script is a **separately authorized migration**, not routine cleanup.

## 8. Changes and review

- Preserve unrelated work and PR scope, including other agents' uncommitted changes. Implement a coherent increment; review the resulting diff before publication.
- If existing practice and a proposed rule differ, explain whether this task requires a new convention or only a localized edit. Avoid an incidental repository-wide style migration.
- GitHub PR descriptions, issue/PR comments and reviews default to **Japanese**; PR titles and commit messages use **English**, as defined in `AGENTS.md`. This file does not change Bot identity, workflow permissions or merge policy.
