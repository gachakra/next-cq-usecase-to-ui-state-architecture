# Coding Rules for Agents — Next.js / React / TypeScript

## Scope and precedence

本規則は、この Repository で新規作成または実質的に変更する Code に適用する。可読性と追跡可能性を支えるものであり、**Application Architecture、State 管理 Mechanism、DI Model、Domain 分割、将来の Refactoring 計画を選択するものではない。**

製品要件と提供された UI Reference はユーザーから見える挙動を定め、本書は実装 Code の書き方と Review 方法を定める。Role、Communication、Authorization、Security は `AGENTS.md`、UI/UX は `DESIGN.md`、調整・Review は `docs/agent/codex-orchestration.md` に従う。Next.js App Router の既存 Convention と Framework 予約 Filename を維持する。

規則を適用することだけを目的に、無関係な File の一括 Rename / Reformat / Refactoring を行わない。既存の文書化された契約、Next.js / React Runtime の挙動、実証済み Code Semantics と規則が衝突する場合は、黙って設計を書き換えず、問題と代替案を示して適切な Scope 判断を得る。

## 1. Dependency visibility and imports

- React、Next.js、Third-party Package、Component、Project Module は明示的に import することを優先する。Import を短くするだけのために依存を隠さない。
- Runtime Value として不要な Type-only Dependency には `import type` を使う。
- 意味のある最も近い Owner Module から import する。実装の出所を隠す、循環依存を見えにくくする、Runtime Import Graph を拡大する巨大 Barrel File は避ける。意図の明確な小さな Public Boundary は許容する。
- `page.tsx`、`layout.tsx`、`loading.tsx`、`route.ts`、`error.tsx` 等の Framework File は Next.js Convention を優先し、一般的な Filename 規則より優先する。
- `'use client'` Boundary、Server-only Import、Serializable Props、Request 固有 State を尊重する。Import の簡略化だけを目的に Server / Client Boundary を越えて Module を移動しない。

## 2. Names and file responsibility

- 全 Call Site を開かなくても対象・Operation・Purpose を識別できる名前を付ける。複数 Operation を扱う Scope では明示的に区別し、意味が曖昧になる `data`、`result`、`isLoading` 等を避ける。
- 各 Domain Object に対応 ViewModel が必要と仮定せず、UI Model は用途と実際の利用目的で命名する。
- Named Class / Interface / Type が中心の File は、Exported Concept と一致する `PascalCase.ts` を優先する。Component 以外で Function が中心の Module は Primary Function と一致する `camelCase.ts` を優先する。React Component Module では `PascalCase.tsx` を利用してよい。既存の局所 Convention が異なる場合はそれに従う。
- 1 Export 1 File を強制しない。**1 coherent responsibility per file（File ごとに一貫した責務）** を優先し、関連する Private Helper は Primary Responsibility と同居してよい。
- File 数削減だけを目的に無関係な State Ownership、Transport、Formatting、Navigation、Domain Behavior を同一 Module に集めない。意味のある責務境界がある場合に分離する。
- 汎用 `utils`、`hooks`、`services` を雑多な処理の置き場として新設しない。Function / Hook は実際に役立つ Feature / Responsibility の近くに置く。Hook 自体は禁止せず、抽出も必須ではない。

## 3. TypeScript contracts and named values

- Module Boundary を越えて意味のある型を維持する。Compiler を通すためだけに既知の契約を迂回する `any`、Unsafe Assertion、Cast を避ける。
- 意味のある再利用可能な契約には Named Interface / Type を使う。単一の Function Argument を意味の追加なしに包むだけの Alias / Input Object は導入しない。Parameter Shape は可読性と Call Site の必要性で選ぶ。
- 安定した名前付き Runtime Value の集合には `as const` Object と対応する Literal Union Type を検討する。例：

```ts
export const DisplayMode = {
  Compact: 'compact',
  Comfortable: 'comfortable',
} as const

export type DisplayMode = typeof DisplayMode[keyof typeof DisplayMode]
```

- これは**名前付き集合が実際に必要な場合**の表現上の選好であり、全 String に新しい抽象化を作る義務でも、適切な TypeScript の代替手段を禁止する規則でもない。Shared Named Value によって意味が明確になる場合、意味ある Magic String を各所に散在させない。
- Behavior が自然に Named Concept に属するなら、任意の Standalone Helper より発見しやすい `Concept.operation()` が明快な場合がある。既存の Application Orchestration を Static Utility Namespace に変換せず、全 Operation を Class Method にする前提を置かない。
- 実際の API Contract がある場合、Transport 向け契約と UI Display Fixture を分離する。Preview JSON から Endpoint や DTO Shape を推定しない。

## 4. React and Next.js state, effects and UI semantics

- 独立した意味がない描画情報は既存 Source から導出する。理由と明確な更新・Lifetime 契約なしに Server Snapshot、Derived UI Value、Request Outcome を別 State へコピーしない。
- Local Editing Draft、User Interaction State、Server 由来 Data を区別する。関連する場合は State Lifetime、Key Identity、SSR / Hydration、Concurrent Request を明示的な設計論点とする。
- React の State / Effect Model に従う。Event Handler に直接属する処理や重複 Derived State の維持のために Effect を追加しない。適切な場合は外部 System との同期に Effect を使う。
- Hook の呼出規則と Server / Client 制約を尊重する。Browser Global は実際に利用できる場所でのみ使用する。
- Navigation は Link、Action は Button の Semantics を使う。製品 Reference が定める Accessible Name、Focus Management、Keyboard、Loading / Empty / Error / Retry を維持する。
- 明快に動作する Vertical Slice を優先する。仮想的な将来機能に備えた汎用 Lifecycle Mechanism、抽象化、Package を先回りして導入しない。

## 5. Code shape and readability

- 最小行数や恣意的な File 数より、Conceptual Clarity、IDE Discoverability、読みやすい Diff を優先する。
- TypeScript / TSX / JavaScript は `.editorconfig` に従い、**通常の Nesting は 2 spaces、Continuation Line は追加 4 spaces** とする。`return (` に続く Expression は Continuation、JSX Descendant や Object / Type Member は各自の通常 Nesting に従う。変更 Code を Project IDE 設定に合わせ、無関係な File を整形しない。
- 意味のある処理単位を空行で区切る。全 Function / Class / JSX Element / Short Callback の先頭へ機械的に空行を入れない。
- 新規・実質的に編集した TypeScript / JavaScript では、単一の `return`、`throw`、Call だけの場合も含め、**`if` / `else if` / `else` の Body に必ず Brace を使う。** 対象 Code の整形では `else` / `else if` と `catch` を直前の `}` の次行に置く。Repository 全体の書換えや Control-flow Semantics の変更はしない。
- 短く読みやすい Ternary は 1 行でよい。それ以外は条件と分岐を改行する。長い複合条件では独立した `&&` / `||` 条件を別行に置き、Short-circuit Semantics を維持する。
- 読みやすくなる箇所で長い Parameter / Argument List、Method Chain を改行する。短い Property Access、JSX Expression、Import、Array、Schema Chain を機械的に分断しない。
- 有益な場合は Return Object の Shape と意味のある Property Grouping を明示する。順序に意味がある Property の並べ替えや、全 Compact Object の展開を避ける。
- TSX / JSX の Attribute は可読性を優先して整形する。複雑な Props / Callback / Conditional / 長い Element では原則 Attribute ごとに改行する。Text Node、Accessible Name、Layout を変えるような Element Content / JSX Whitespace / Markup の機械的書換えは**行わない。**
- CSS の短い Declaration は Compact のままでよい。Selector / Cascade Behavior を維持し、目的なく Formatting Tool や Project-wide Style を変更しない。

### Formatting decisions for TypeScript and TSX

以下は IDE 出力と生成 Code の Review を容易にする規則。**新規・実質的に編集する Code** に適用し、無関係な既存 File には適用しない。`.editorconfig` は IDE の設定を示し、現時点の ESLint が全てを強制するわけではない。

**通常の Indent と Continuation：** Function、Object Literal、Type Literal、Array、JSX Element は各々 2 spaces の Nesting。前行から続く Expression はその行の開始位置に追加 4 spaces。特に複数行 `return (` から返す JSX は Continuation Indent を使う。以降の JSX Descendant 全てを Continuation とみなさない。

```tsx
export function JourneyHeading() {
  return (
      <section aria-label="旅のつづき">
        <h2>旅のつづき</h2>
      </section>
  )
}
```

この例は意図した IntelliJ 整形結果を示す。JSX Attribute の正確な改行は TypeScript / JSX IDE 設定にも依存する。`ij_html_*` Property は TSX 整形の保証ではない。同等と主張する前に実際の IDE 出力を確認する。

**Function / Declaration Body：** 意味のある処理 Phase を空行で区切る。複数の独立した Step / Member を含む非自明な Function / Class / Interface では、開始 Brace の後の空行で Body を視覚的に区切ってよい。複数行 Signature や型付き Destructured Parameter の後も、短い Body であっても空行で開始を示してよい。単純な Declaration と短い Callback は Compact に保つ。関連する短い Declaration はまとめ、異なる Phase の間に空行を置く。

**Condition / Ternary：** 短く読みやすい Ternary は 1 行でよい。長い場合は `?` と `:` を Continuation Line の先頭に置き、分岐を視覚的に区別する。複合条件では `&&` / `||` を後続行の先頭に置くことを優先する。括弧、評価順序、Short-circuit Behavior を維持する。複数行の複合条件と Guard 対象の Action（単一の `return` / `throw` を含む）は開始 Brace 後の 1 空行で区切ってよい。短い条件の Guard は Compact に保つ。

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

**Parameter / Argument / Call Chain：** 位置 Parameter / Argument が 3 個以上なら括弧内で原則 1 つずつ改行する。2 個以下は Call が明快になる配置を選ぶ。長い Chain は意味のある Operation Boundary（`.map`、`.filter` 等）で改行し、短い Access（`plan.id`、`response.ok`）ごとや、単に行を増やすために Receiver と最初の自明な Property の間で分断しない。読みやすい長い Import や単純な Inline Object を機械的に折り返さない。

**JSX Attribute Layout：** Attribute が 0 / 1 個または少数の短い通常 Attribute で明快な Tag は 1 行でよい。3 個以上の実質的な Props、Event Handler、Conditional、長い Expression、責務を読み取りにくい Component では複数行 Attribute を優先する。IDE が許す場合は手動で意味を持たせた最初の Attribute の位置を保持し、HTML EditorConfig Key が TSX の配置を決定すると仮定しない。開始 Tag が複数行なら実質的な Children を後続行に置く。Text-node Whitespace、Accessibility Attribute、Handler Semantics、Element 順、Component Ownership を維持し、Inline Content を機械的に改行しない。

```tsx
<PlanCard
    plan={plan}
    eager={index === 0}
    heading="h3"
/>
```

**Object / Return Shape：** Object / Type Literal の Member は通常の 2-space Nesting であり、自動的に Continuation Line になるわけではない。複数行の Object Literal は IntelliJ の **Align on value** を原則とする。Member 自体の Nesting は 2 spaces のまま、同じ意味の Group 内で Key（Computed Property / String Key を含む）の長さに応じてコロンの後ろの空白を増やし、Value の開始列を揃える。独立した意味の Group を区切る説明 Comment や空行がある場合は各 Group で揃えてよい。Shorthand / Spread / Method にコロンや不要な空白を追加しない。Nested Object は各階層・各 Group で独立して揃える。短い一行の Object を Alignment のためだけに展開せず、Type Literal / JSX / 文字列の内容にこの Value Alignment を機械的に適用しない。`.editorconfig` の既存 `ij_javascript_align_object_properties = 1` / `ij_typescript_align_object_properties = 1` を利用し、CI の成功だけで Alignment の遵守を保証しない。視覚的な対称性のために評価順・Spread 順を変更しない。Factory 的な Return では実質的な Operation を先に定義し、重い Logic を Return Object 内に隠さず、簡潔な Public Shape を返す。

**Formatting Verification：** Lint / Test / Build 成功後も上記規則と Diff を照合する。これらは直接の Style 確認の代替ではない。IntelliJ 等の Formatter が異なる結果を出す場合、具体的な Construct と Tool / 設定を報告し、代替案を比較して安定した規則を合意してから適用範囲を拡大する。単一 File の整形を合わせるだけのために新 Formatter や Global Auto-fix を導入しない。

### Declaration, operation and value-shape spacing

縦方向の空白は行数目標ではなく**概念的な境界**を表す。以下の区別を一貫して適用する。

- 複数の意味ある Member を持つ実質的な Named Class / Interface では、開始 Brace と最初の Member、独立した Member 同士を空行で区切ってよい。単一 Member の Type / Compact Interface に空行は不要。
- 複数 Phase の Function / Method は開始 Brace 後に空行を置いてよい。短い Guard / Callback / 1 文 Function / 単一の Top-level `try/catch` 処理単位には要求しない。
- Input Normalization、Dependency Setup、Derived Value、Action、Effect 等の異なる Phase を空行で区切る。短い Provider / Hook でも、最終 Return が新たな Phase を表す場合は Setup / Validation と区切る。
- 複数の意味ある Concept Operation をまとめる Named Companion Object は Method を視覚的に分けてよい。Named Constant Set / 通常 Object Literal は **Value Declaration** であり自動的に Method Collection とみなさず、開始空行を加えない。
- 関連する短い Declaration はまとめる。無関係な Group や独立した長い Derived Computation は区切る。空白追加だけのために隣接 JSX Attribute や自明な分岐間に空行を入れない。
- 原則 Public Function をそれを支える Private Helper より先に配置し、読者が Public Entry Point を先に見られるようにする。同一 File の Module-private Class が Operation を所有し、Public Hook が React への接続だけを担う場合は Class を Hook より先に置くことを優先する。Declaration 並べ替えでは Runtime Value の初期化順序・Side Effect を維持する。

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

複数の**実際に異なる責務 Group**（Input、Data Dependency、UI Projection、Effect / Reaction、Action 等）を持つ大きな Page / Component / UI Orchestration Scope では Section Comment が有益な場合がある。使用時は `/* ===== Section Name ===== */` とし、直前に 2 空行、直後に 1 空行を置く。全 Component / Hook に Section Heading を要求しない。ただし React Component で State / Derived State / Effect / Action / Input の解釈などと JSX の返却が同じ scope にある場合は、責務 Group を明示し、最後の JSX return の直前を `/* ===== Render ===== */` で区分することを基本とする。JSX の返却だけを行う短い Component や単一責務の Helper に機械的に追加しない。変数ごとの命名ではなく実際の責務境界を示す。

Section 名の候補は `Inputs` / `Dependencies` / `Query Execution` / `Command Execution` / `Local State` / `View Model / Derived State` / `Synchronization / Reactions` / `Actions` / `Render`。固定の順序・必須セットではなく、Component の実際の構造に応じて省略・具体化する。`Render` は JSX を返す箇所を識別するための見出しであり、React の Render Phase がその箇所から開始するという意味ではない。Hook の呼出順序や処理順序は、Section の追加だけを理由に変更しない。視覚的対称性だけのための Alias や State Copy を避ける。

### Naming, call-site shape and API readability

関連する Domain / Feature 用語を Symbol と Filename で発見しやすく保つ。Navigation に有益なら意味ある Primary Export と Filename の一致を優先する。Named Concept / Type / Class / Interface / Companion Object / 独立した Named Configuration Object は `PascalCase.ts`、Function-primary Helper は `camelCase.ts`、React Component は `PascalCase.tsx`。Framework 予約 File は例外。Application Operation の命名は Feature と検索 Workflow に自然な場合、**対象（Subject）に続けて Operation** を置く。命名形式を満たすためだけに抽象化を導入しない。

- Named Concept / Configuration Object は型であることを要件とせず、独立した概念・責務を公開する Primary Export の値にも PascalCase を使用し、Filename と一致させる（`TokyoYmdFormatter.ts` / `LoadingLabel.ts` / `ToastContainerOptions.ts`）。Local Variable や単なる内部設定値は camelCase とする。Function-primary module は引き続き camelCase とする。

- 所有場所や利用範囲から自明な修飾語は、責務の識別に必要な場合を除き付けない。例えば UI feedback 内の Toast に `Application` を重ねず、`Toast.module.css` / `ToastContainerOptions` とする。Application と Domain 等の区別自体が意味を持つ既存の Architecture 語彙はこの理由だけで変更しない。

- 単純な 2 つの位置 Parameter を避けるためだけに Named Argument Object / `XxxInputs` Alias を作らない。Optional Field、Semantic Identity、長い Parameter List が理由になる場合は Object を使う。
- Call / Declaration の位置 Argument / Parameter が **3 個以上**なら原則 1 つずつ改行する。2 個以下でも一覧性のために分けてよい。文字数閾値を強制するより Callback / Nested Array の読みやすさを保つ。
- Object Destructuring を Parameter に使う場合も、単一の位置 Parameter として数えるだけでなく Binding Property の一覧性を考慮する。React Props を含め、**3 個以上の Binding Property は原則 1 個ずつ改行**する。1〜2 個でも Identifier / Type / Default Value が長い場合や Declaration が読みにくい場合は改行する。短い場合は Inline でよい。複数行の Object Binding は既存の `PlanCard` / `LoadingRegion` と同様に `{` の次行から 2-space indent で記述し、最後の Property にも trailing comma を置き、`}: Props)` を揃える。改行だけを理由に Parameter の構造や Property 順序を変更しない。
- 長い Return Type は一覧性が向上する場合に Continuation Line に置いてよい。全 Return Type の必須規則ではない。`():` の境界を明確に保つ。
- Operation Availability が単一の既存 State を越える実際の Policy を持つなら意味のある `can...` Predicate を優先する。独立した意味のない `canRefresh = !isLoading` 等の Alias を機械的に作らない。
- Object / Type Property は恣意的な Alphabetic Sort ではなく、原則**意味の順序**（Identity と Status、関連 Date、表示 Form の順等）に従う。React Props は Caller の読み方を反映する Grouping を維持する。評価順、Spread Override、Serialization Semantics が重要な Field を並べ替えない。
- Factory / 公開 Hook の Return Object は**明快な Public Shape** を示す。実質的な Operation / Derived Logic は Return より前で定義し、内部に実装を埋め込まない。Compact な Return Property 全ての間に空行を入れない。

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

これらは可読性上の選好であり、特定の Domain / Application / Hook Layer を作る要件ではない。

### Chain, JSX and CSS details

Token の長さではなく **Operation** と Ownership が見えるように改行する。簡潔な Chain はまとめ、長い Chain は `.filter` / `.map` / `.some` 等の意味ある Step の前で改行する。`plan.visits` / `response.ok` は分断しない。型検証・Schema API では短い Type Entry（`z.string()`、`z.object(...)`）をまとめ、行数を増やすだけのために `z` と `.string()` を分けない。

JSX の**最初の Attribute の位置と Attribute の折返しは別の判断。** 1〜2 個の単純な Attribute を持つ短い Element は Inline でよい。長い Component や複雑な Conditional / Event Handler は JSX Props の順を保って複数行を優先する。開始 Tag を改行した場合、通常実質的 Children は後続行に置くが、React JSX Text Whitespace と隣接 Inline Element は描画される意味を変え得るため意図的に維持する。そのような Expression の整形後は Accessibility Label と実際の DOM / Text を確認する。

JSX Prop 内の短く読みやすい Ternary は 1 行でよい。Prop が長い場合や分岐の一覧性が向上する場合は改行を検討する。改行する場合は Prop の開始位置から標準 4-space Continuation Indent で `?` と `:` を置くことを優先する。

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

短い CSS の単一 Property Rule は Compact のままでよい。整形の一環として一般的な CSS Property 並べ替えや Selector 再編を行わない。Cascade と Specificity を維持する。概ね 120 columns は**改行を検討する目安であり厳格な上限ではない。** 一貫した長い Import / Expression は実際に読みやすければ 1 行でよい。

## 6. Comments, JSDoc and TSDoc

`AGENTS.md` に従い、説明 Comment と JSDoc / TSDoc の説明文は原則**日本語**とする。Identifier、Public API Name、確立された技術用語は本来の形を保つ。

- 非自明な意図、責務、Input / Output Semantics、Invariant、Error、Side Effect、State Lifetime、Concurrency、Server / Client 制約を、必要に応じて記述する。
- Public Contract / Architecture Contract の意図が Signature から明らかでない場合、自明な Local Helper より十分な説明を残す。
- 一文の説明でも複数行 JSDoc 形式を使う。

```ts
/**
 * 表示用の入力から空白だけのタイトルを除外する。
 */
```

- TypeScript 型を繰り返すためだけに `@param` / `@returns` を追加しない。自明でない Normalization、例外的 Case、Sentinel Value、Side Effect を説明する。
- 一見特殊な判断をなぜ行ったかを説明する Comment は、実装の言い換えより価値がある。Comment 数の目標を満たすだけの追記をしない。
- 契約を変更する場合は関連する既存文書と整合させる。既存 Comment を翻訳するだけのために無関係な File を書き換えない。

## 7. Formatting and verification boundaries

- 整形前に承認済み Task の正確な対象 File を特定する。Formatter / Auto-fix Tool はその Path に対して実行し、無関係な Working Tree 全体を再帰的に対象としない。
- 拡張子や Directory が同じという理由だけで Ignore File、生成物、未追跡の個人 File、他 Agent の編集を自動整形しない。
- **現在自動化されている**規則の正本は `.editorconfig`、`eslint.config.mjs`、既存 Script とする。文書上の整形選好は ESLint が Check している証拠ではない。
- 通常の Feature 作業で、既存 Code と影響を Review せずに Formatter、Lint Rule、Repository-wide Migration、CI 要件を追加しない。
- 変更後、必要に応じて影響する Type、Lint、Test、Build、関連 Browser 挙動を検証する。**実際に実行したもの**、省略したものと理由を報告し、Source Review から Runtime 成功を推定しない。
- Code Splitting、Lazy Loading、Tree-shaking の検討では実測 Performance / Bundle Data を優先する。小さな内部 Module では仮想的な Micro-optimization より Correctness、Semantic Ownership、Readability を優先する。


### When and how to run a formatter

**承認済み編集の品質と総作業コストを改善するなら、単一 File でも積極的に Formatter を使ってよい。** 最小 File 数を条件にしない。自動整形が適切で IntelliJ IDEA CLI が利用可能なら、`format.sh` を**早期の候補**とするが必須依存にはしない。起動にかかる作業、限定 Lint Fix、手動修正、後続 Diff 確認を比較し、最小の信頼できる方法を選ぶ。全編集時、保存時、Global CI Gate での実行は**必須ではない。**

実行前：

1. 実際の Worktree、Branch、Staged / Unstaged / Untracked State、**Task が許可する正確な File List** を確認する。他ユーザー・他 Agent の変更を守り、必要に応じて安全な隔離 Checkout を使う。
2. IntelliJ CLI、`--fix` 付き Linter、その他 Formatter には明示した影響 File Path を渡す。Task が Directory 内の File に触れるだけの理由で広い Directory や全 Repository を指定しない。管理対象 File は候補であって**包括的許可ではない。** Commit 予定の明示選択された新規 File も対象にできる。
3. Ignore / Generated Artifact、無関係な未追跡個人 File、Local Backup、無関係な Hidden Directory を除外する。Task が明示的に所有する Dotfile は許可範囲で整形できる。Hidden であること自体は許可でも禁止でもない。
4. 実際に利用可能な IntelliJ Installation / CLI を確認し、その環境で対応する Flag（該当する場合 `-allowDefaults` 等）を使用する。macOS の一般的な Application Path は `/Applications/IntelliJ IDEA.app/Contents/bin/format.sh` だが、Agent の Sandbox に存在すると仮定しない。実行のため Sandbox / Permission 制約を迂回しない。

実行後は**実際の Diff** を確認し、Scope 内の変更だけが生じたことを確かめる。利用可能なら変更に適切な限定 Lint / Typecheck / Test / Build を実行する。`npx eslint <path> --fix` は ESLint が実際に強制する規則を修正できるが、全 IntelliJ Layout を再現するものではない。JSX Text Node、Attribute 配置、Property Alignment、意味のある改行、Runtime Behavior を変え得る整形には手動調整が必要。Formatter が利用不能・非対応・不適切なら Scope を慎重に限定した手動編集を行い、未実施の整形 Check を明示する。

`git ls-files`、Formatter の成功 Exit Status、ESLint / CI 成功を、完成した TSX が人間向け規則全てに一致する証拠としない。変更 Code を直接確認する。Repository-wide Format や新規 Formatter / Auto-fix Script は**別途承認された Migration** であり日常の Cleanup ではない。

## 8. Changes and review

- 他 Agent の未コミット変更も含め無関係な作業と PR Scope を維持する。一貫した変更単位を実装し、公開前に Diff を確認する。
- 既存の実践と提案規則が異なる場合、今回の Task が新 Convention を必要とするか局所的な変更だけでよいかを説明する。付随的な Repository-wide Style Migration を避ける。
- `AGENTS.md` に従い、GitHub PR 本文、Issue / PR Comment、Review は原則**日本語**、PR Title と Commit Message は**英語**。本書は Bot Identity、Workflow Permission、Merge Policy を変更しない。
