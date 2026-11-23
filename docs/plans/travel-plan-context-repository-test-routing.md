# TravelPlan Context / Repository / Test Routing — 実装計画と受入契約

> **Status: Proposed implementation / not yet executed.** Base: PR #14 Merge Commit `4394987c27b6c6719ca4932c952063408f04f316`。今回のPRの設計・レビュー対象。実装時には実際のHEADと正式なAgent/Coding Rulesを再確認する。
>
> 背景とBefore/Afterの図は[設計変遷](../architecture-evolution/travel-plan-context-and-test-routing.md)を参照。製品挙動は現行[Home UI Reference](../ui-reference/home-journey/behavior.md)と[Plan List UI Reference](../ui-reference/plan-list/behavior.md)を優先する。

## 目的と制約

**一つの意味あるVertical Sliceで**、TravelPlanを`contexts/TravelPlanner/kernel/TravelPlan`のOwnerへ移行し、Infrastructure Repository、Page Composition、Server Fixture、開発専用Browser Testを責務分離する。名寄せとImport更新も同じScopeで行うが、無関係な一括移動/Formatterはしない。

**今回の確定方向**
- ContextがDomain Meaningを所有し、その下で必要な`domain/`・`usecases/`・`infrastructure/repositories/`・`presentation/`のみを使用する。Capabilityを先行生成しない。
- `TravelPlanListUseCase`・`QueryExecution`・Home/Plan List UIの既存Behaviorは保持。
- Concrete `TravelPlanHttpRepository`をClassで実装し、通常の開発用HTTP EndpointはFixtureの成功データを返す。`TravelPlanFakeRepository`は`infrastructure/repositories/testing/`でTest Caseの成功/空/失敗/再試行を再現する。
- `?preview=`のPage解釈、Runtime `scenario`、HTTP `attempt` / `completedAttempts`を通常経路から撤去する。
- Browserで直接Error等を再現する利便性は`?test=`へ置き換え、Next 16の`src/proxy.ts`で開発専用の内部Test PageへRewriteする。実装は`test`を通常Page・UseCase・HttpRepositoryへ渡さない。
- Server専用の通常Fixtureは`src/server/fixtures/`に配置し、Route Handlerは`src/app/**/route.ts`のNext Conventionを維持。Server専用Mutable Global Counter/Scenarioを作らない。
- 本番Backend契約/認証/本番APIの完成を装わない。本番HomeのUnavailableとPlan List / Development Endpointの404を維持する。

## 1. 既存ファイルの移行マップ（主な例）

| 現行 | 責務 / 新しいOwner |
|---|---|
| `src/features/travel-plans/TravelPlanListUseCase.ts` | `contexts/TravelPlanner/kernel/TravelPlan/usecases/` |
| `src/features/travel-plans/TravelPlanRepository.ts` | Contract。`domain/repositories/`候補。ただしApplication専用Read Portの可能性は`TravelPlanSummary`の意味から検討 |
| `src/dev/travel-plan-preview/infrastructure/createPlanListPreviewRepository.ts` | `infrastructure/repositories/TravelPlanHttpRepository.ts`へ通常HTTP処理を移す。Scenario/Attemptは持ち込まない |
| `src/dev/travel-plan-preview/composition/*` | 通常Client Composition / Test Client Compositionへ整理。Scenario受渡しWrapperは廃止 |
| `src/dev/travel-plan-preview/planListPreviewScenario.ts` | 通常Runtimeから削除。`test` Case選択は開発用Test Page側の独立Contract |
| `src/features/travel-plans/HomeJourney.tsx`、`PlanCard.tsx`、`plan-list.tsx`、`TravelPlanLoading*.tsx` | Context内`presentation/`。`plan-list.tsx`は`PlanList.tsx`などSymbol/File名を揃える |
| `src/features/travel-plans/selectHomeJourneyPlans.ts`、`plan-covers.ts` | 表示専用の選別・Fixture依存Illustrationを、意味に応じてPresentation所有へ。Serverでの本番Cover決定は今回未実装 |
| `src/app/(endpoints)/api/dev/travel-plans/route.ts` | Test専用Queryを除去し、開発時の通常データを返すAPIへ整理。提案URLは`GET /api/travel-plans`、本番は未実装/404 |
| `docs/ui-reference/plan-list/fixtures/sample-plans.json` | UI比較資料として維持。実行用通常サンプルデータのOwnerを`src/server/fixtures/travel-plans/`に分け、変更時の整合性を検証 |
| `src/query/*`、`src/components/MichiHeader.tsx` | このScopeでは主要Contractを維持。Context外の共有UI/Execution機構のため機械的な移動をしない |

`TravelPlanRepository`のInterface名とOutputを保つことを第一候補とするが、Outputが一覧Purpose固有であればPort所有はApplication側が自然になり得る。`domain/`→`presentation/` / `usecases/`という逆依存を実装しない。これを満たせない場合は最小の代案・その理由を実装前のPRコメントに記録して判断する。型を満たすための新規Domain Aggregateや架空のDTOは作らない。

## 2. Page Composition / Runtime Boundary

### Normal (no Test query)

```text
Home / Plan List Route
  -> development: Client Compositionを構成
     -> TravelPlanHttpRepository (Class、HTTP)
     -> TravelPlanListUseCase (React independent)
     -> useQueryExecution (既存Contract)
     -> HomeJourney / PlanList (既存UI)
  -> GET /api/travel-plans
     -> Server Route Handler
     -> src/server/fixtures/travel-plans の通常データ
  -> production: 現行Guard（Home unavailable, Plan List 404）
```

UseCase / RepositoryのInstanceは同じ画面の再Renderで不要に再生成しない。HookによるCompositionなら`useState`などで安定した寿命を持たせ、`useMemo`のキャッシュだけをSemantic Identityの保証に使わない。SSR/Client境界でClassをPropsへシリアライズしない。新しいReact Context Providerを必須としない。

### Test (dev only)

```text
Browser URL: /?test=initial-error  or  /travel-plans?test=refresh-error
  -> src/proxy.ts
     -> pathname / test query / NODE_ENV を判定
     -> NextResponse.rewrite("/__test/home" or "/__test/travel-plans")
  -> 内部 Test Page (Server entry; dev guard, Case validation)
     -> serializable Case IDだけ Client Test Compositionへ
     -> TravelPlanFakeRepository (Clientで構成)
     -> 同じ TravelPlanListUseCase / useQueryExecution / UI
```

- `test` Case IDは`empty`、`initial-error`、`refresh-error`を初期セットとする。`normal`は通常URLで確認する。HomeのRefresh操作の有無など画面の意味と合わないCaseは無理に共有しない。新規Caseは対象機能と目的で識別し、必要になれば`list.xxx`等のName Scopeを拡張できる。
- `?test=`のない通常PageはテストCaseを一切認識しない。`?preview=`の互換Aliasは作らない（必要なら明示理由を提案）。
- 不正・空値・重複した`test` Queryは、開発中も意図せずNormalへFallbackせず404等の明確な失敗にする。`/__test/...`への直接アクセスは少なくとも本番で確実に拒否。ProxyにClient/Server Database処理を持ち込まない。
- 参照先はBrowserに見せるURL`/travel-plans?test=...`等を維持し、内部`/__test`をHeader Link・Historyへ漏らさない。Test PageとNormal Pageで同じUIを使い、専用UIをコピーしない。
- Test FakeはCallback/Response Sequence等を使って独立したInvocation単位のOutcomeを制御。Fakeの内部Counterは許すが、HTTPの`attempt`は廃止する。Request開始前のAbort、通信中Abort、Strict ModeのSetup/Cleanup時に「テストケース何回目」が崩れないよう明示的にテストする。
- `server/fixtures`はServerのみで読み込む。ClientのTest Fakeが必要とする表示用SampleはServer専用ModuleをImportしない形で扱い、UI Ref fixtureを直接本番DTOと解釈しない。

## 3. 主要な受入シナリオ

| 経路 | 必須動作 | 注意点 |
|---|---|---|
| 開発`/` | 旅行中/将来の一覧Preview、JST選別、最大3件 | 通常HTTP、`test`不知 |
| 開発`/travel-plans` | 全件、初回Loading、手動Refresh、Card保持 | 通常HTTP、Header/Toast/Focus |
| 開発`/?test=empty` | HomeのEmpty表示 | Test Fake、通常PageのCopyなし |
| 開発`/?test=initial-error` | 初回失敗→Retry→復旧 | 1失敗1通知、Focus復帰 |
| 開発`/travel-plans?test=empty` | Plan ListのEmpty | 同じList UI |
| 開発`/travel-plans?test=initial-error` | 初回失敗→Retry/Refresh→復旧 | ボタン位置とFocus |
| 開発`/travel-plans?test=refresh-error` | 正常→更新失敗2回→復旧 | 保持/消去/通知と次回成功 |
| 開発`?test=unknown` / 重複 | ケース未定義として拒否 | Fallbackで隠さない |
| 本番`/` | 現行Unavailable（通常/`?test`の安全性） | Fake/Fixtureを出さない |
| 本番`/travel-plans` | 現行404 | Test Page直接アクセスも404 |
| 本番`/api/travel-plans` | Backend未接続のため404 | Fixtureを公開しない |
| 旧`/api/dev/travel-plans?...` | 旧Scenario/Attempt endpoint廃止 | 少なくとも通常の用途で不通 |

**Browser検証:** 320 / 390 / 1440px、SSR→Hydration、Refresh / Back / Header Navigation、Short Viewport、通常/Reduced Motion、KeyboardとFocus、Toast表示中の更新ボタンの実マウス操作、HeaderへのFocus移動と旧Request Abort。手動確認したものと自動化したものを区別する。

## 4. テストと境界

- **UseCase/Fake:** Normal、Empty、初回Error後Success、Refresh失敗連続後Success、Error Identity、Abort Signal、古いCompletion、Instance Lifetimeを検証。
- **HttpRepository:** Scenario/Attemptを送らないこと、HTTP 200 / 非2xx / Network failure / Abort / Invalid JSON、必要なResponse VerificationとCause保持を検証する。Fakeを使うUnit TestだけでHTTP経路の検証が済んだとみなさない。
- **Proxy/Test Page:** Rewrites、Query検証、直接Test URL拒否、開発/本番差、RSC Client Navigation、Server/Client Props Serializationを検証。
- **Server API:** HTTP通常応答、開発専用のFixture、Production 404、旧Endpoint/Query利用不可を検証。Fixtureの元データと公開Responseは同じ概念と限らない。
- **Import Graph:** 通常`src/app/(pages)`と通常Context/Clientから`infrastructure/repositories/testing`、`src/server`、`/__test`の実行Moduleが推移的に混入しないこと。Server Route HandlerとClient Compositionの境界も検査。
- **QueryExecution回帰:** `data/error/isPending/isSuccess/isError/completedAt/failureId/refresh`の現行契約、同じErrorの個別失敗通知、Strict Mode、Abort、旧Completionの無視を維持。
- **一般検証:** `npm ci`、`npm run lint`、`npm run typecheck`、`npm test`、`npm run build`、`git diff --check`。実行した結果だけ記録。Production Buildを起動してDev Test Routeの404とFixture流出防止を確認。

## 5. Commit構成とReview Gate

1. **Context / Naming / Imports:** `src/features/travel-plans`の責務配置・TSX命名、既存Test更新。挙動変更を最小化。
2. **Repository / Composition:** ClassのHttpRepositoryと通常Composition、API通信を整理。不要なPreview Wrapperを撤去。
3. **Server Fixture / API:** 通常のFixture応答と開発/本番Guard、Transport検証。既存のUI Ref fixtureは保存。
4. **Browser Test Harness:** `src/proxy.ts`、Test Page、Fake Repository、`?test=`、Scenario/Attempt撤去、Browser Case回帰。
5. **Documentation / Verification:** Architecture EvolutionのBefore/Afterを実装実態へ合わせ、Test/Browser結果、残件、Trade-offを記録。

各段階は概念単位のCommitであり、修正・Reviewの必要性によって分けてよい。**PRは1つ、Squash禁止、Branchは維持、MergeはOwnerの明示承認が必要。** Initial Reviewable Deliverableが公開されたら最新`AGENTS.md` / `codex-orchestration.md`のReady規則を守り、重大Blockerと未検証項目を区別する。Ownerが明示したTask/PRの操作権限を超えない。

## 6. Scope外 / 後続候補

- 本番Backend、認証、永続化、実Transport DTOの正式契約
- 全Page共通のReact DI Container / Global Test Provider
- QueryExecution/CommandExecutionの汎用再設計、Query Cache、TanStack Query等への切替
- Headerの共通Layout移動（現行は画面ごとに配置し、Preview Queryの撤去後に必要なら別途評価）
- Place / Budgeting等、まだないKernel / Capabilityの先行生成
- 本番のPlace→Cover画像選択API化（現行UI Fixture用`plan-covers`は今回表示回帰を優先）
- 既存UI Reference / READMEの大幅改稿、無関係な一括Formatting

作業中に新しい問題を発見した場合、無関係なArchitecture変更を実装へ紛れ込ませず、**(1)現象 (2)原因と影響 (3)選択肢 (4)最小対応案**をPRに記録して範囲判断する。
