# TravelPlan Context / Repository / Test Routing — 実装計画と受入契約

> PR #15 の受入契約。基点は PR #14 のマージコミット `4394987c27b6c6719ca4932c952063408f04f316`。Domain の所有と Page 単位の Repository DI は追加指示で確定した。 [変更要求](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7100617176)、[追補](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7100769033)
>
> 背景とBefore/Afterの図は[設計変遷](../architecture-evolution/travel-plan-context-and-test-routing.md)を参照。製品挙動は現行[Home UI Reference](../ui-reference/home-journey/behavior.md)と[Plan List UI Reference](../ui-reference/plan-list/behavior.md)を優先する。

## 目的と制約

TravelPlan を `contexts/TravelPlanner/kernel/TravelPlan` に移し、Domain 契約、データソース、Page 単位の Repository DI、開発・本番共通の公開用 Fixture と開発用 Browser Test を整理する。

**今回の確定方向**

- `domain/` が一覧データと Repository 契約を所有する。`providers/` が Page 単位の DI、`presentation/components/` がコンポーネントと専用 CSS を所有する。
- 公開 `useTravelPlanListUseCase()` と非公開 `TravelPlanListUseCase` を同じモジュールに置く。Class の Operation は注入された Repository のみを使う。`QueryExecution` と Home / Plan List の既存挙動を維持する。
- 両環境の通常ページは `TravelPlanHttpApi` で同じ API を呼び出す。`TravelPlanFakeDataSource` は `infrastructure/repositories/testing/` で開発時のテストケースを再現する。
- `?preview=`のPage解釈、Runtime `scenario`、HTTP `attempt` / `completedAttempts`を通常経路から撤去する。
- Browserで直接Error等を再現する利便性は`?test=`へ置き換え、Next 16の`src/proxy.ts`で開発専用の内部Test PageへRewriteする。実装は`test`を通常Page・UseCase・TravelPlanHttpApiへ渡さない。
- Server専用の通常Fixtureは`src/server/fixtures/`に配置し、Route Handlerは`src/app/**/route.ts`のNext Conventionを維持。Server専用Mutable Global Counter/Scenarioを作らない。
- 通常 API は開発・本番で同じ公開用サンプルを返す。通常ページと API が環境に応じて分岐する暫定制限を撤去する。 [通常経路の確定](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7127174706)

## 1. 既存ファイルの移行マップ（主な例）

| 移行前 | 移行後と責務 |
|---|---|
| `src/features/travel-plans/TravelPlanListUseCase.ts`、初回実装の公開 Class | `usecases/useTravelPlanListUseCase.ts` に公開 Hook と非公開の Operation Class を同居させる |
| 初回実装の `usecases/TravelPlanRepository.ts` と `TravelPlanSummary.ts` | `domain/repositories/TravelPlanRepository.ts` と `domain/TravelPlanSummary.ts` |
| 旧 `createPlanListPreviewRepository.ts`、初回実装の `TravelPlanHttpRepository.ts` | `infrastructure/repositories/TravelPlanHttpApi.ts` が通常 HTTP 取得を担当する |
| 初回実装の `testing/TravelPlanFakeRepository.ts` | `infrastructure/repositories/testing/TravelPlanFakeDataSource.ts` がテストの応答順序を担当する |
| 初回実装の `presentation/composition/*` | `providers/` の通常用・テスト用 Client Provider を Page で選択する。両経路で同じ UI と公開 Hook を使う |
| `src/dev/travel-plan-preview/planListPreviewScenario.ts` | 通常Runtimeから削除。`test` Case選択は開発用Test Page側の独立Contract |
| HomeJourney、PlanList、PlanCard、TravelPlanLoadingRegion、TravelPlanLoadingIndicator と専用 CSS | `presentation/components/<ComponentName>/` に TSX と同名の CSS Module を置く |
| `selectHomeJourneyPlans`、`planCover` | 利用する HomeJourney と PlanCard の各ディレクトリへ移す |
| `src/app/(endpoints)/api/dev/travel-plans/route.ts` | `src/app/(endpoints)/api/travel-plans/route.ts` が両環境で公開用サンプルを返す。旧パスは 404 |
| `docs/ui-reference/plan-list/fixtures/sample-plans.json` | UI比較資料として維持。実行用通常サンプルデータのOwnerを`src/server/fixtures/travel-plans/`に分け、変更時の整合性を検証 |
| `src/query/*`、`src/components/MichiHeader.tsx` | このScopeでは主要Contractを維持。Context外の共有UI/Execution機構のため機械的な移動をしない |

## 2. Page 単位の Repository DI と実行境界

### 通常 Route

```text
開発・本番共通の Home / Plan List
  -> TravelPlanHttpApiProvider が TravelPlanHttpApi を登録
  -> useTravelPlanListUseCase() が Context の Repository で Operation を生成
  -> 共有 UI の useQueryExecution が Operation を実行
  -> GET /api/travel-plans -> Route Handler -> src/server/fixtures/travel-plans
```

Repository と UseCase は同一画面の再レンダー間で保持する。Test Page は検証済み Case 名で Provider の `key` を切り替え、配下の Repository、UseCase と画面状態を作り直す。具象クラスは Client Provider が生成する。Server から Client へ渡す構成データはシリアライズ可能な値にする。

### Test (dev only)

```text
Browser URL: /?test=initial-error  or  /travel-plans?test=refresh-error
  -> src/proxy.ts
     -> pathname / test query / NODE_ENV を判定
     -> NextResponse.rewrite("/__test/home" or "/__test/travel-plans")
  -> 内部 Test Page (Server entry; dev guard, Case validation)
     -> 検証済み Case 名で TravelPlanFakeDataSourceProvider を構成
     -> Provider が Client 側で TravelPlanFakeDataSource を登録
     -> 同じ useTravelPlanListUseCase() / useQueryExecution / UI
```

- `test` Case IDは`empty`、`initial-error`、`refresh-error`を初期セットとする。`normal`は通常URLで確認する。HomeのRefresh操作の有無など画面の意味と合わないCaseは無理に共有しない。新規Caseは対象機能と目的で識別し、必要になれば`list.xxx`等のName Scopeを拡張できる。
- `?test=`のない通常PageはテストCaseを一切認識しない。`?preview=`の互換Aliasは作らない（必要なら明示理由を提案）。
- 開発では不正・空値・重複した `test` を 404 で拒否する。本番の公開 URL に付いた `?test=` は通常ページを表示する。内部 `/__test/...` への直接アクセスは両環境とも 404。
- 参照先はBrowserに見せるURL`/travel-plans?test=...`等を維持し、内部`/__test`をHeader Link・Historyへ漏らさない。Test PageとNormal Pageで同じUIを使い、専用UIをコピーしない。
- Test FakeはCallback/Response Sequence等を使って独立したInvocation単位のOutcomeを制御。Fakeの内部Counterは許すが、HTTPの`attempt`は廃止する。Request開始前のAbort、通信中Abort、Strict ModeのSetup/Cleanup時に「テストケース何回目」が崩れないよう明示的にテストする。
- `server/fixtures`はServerのみで読み込む。ClientのTest Fakeが必要とする表示用SampleはServer専用ModuleをImportしない形で扱い、UI Ref fixtureを直接本番DTOと解釈しない。

## 3. 主要な受入シナリオ

| 経路 | 必須動作 | 注意点 |
|---|---|---|
| 開発・本番の `/` | 旅行中・出発前を JST で選別し、最大3件を表示 | 共通の HTTP 取得 |
| 開発・本番の `/travel-plans` | 全件、初回 Loading、更新中のカード保持 | 共通の HTTP 取得 |
| 開発`/?test=empty` | HomeのEmpty表示 | Test Fake、通常PageのCopyなし |
| 開発`/?test=initial-error` | 初回失敗→Retry→復旧 | 1失敗1通知、Focus復帰 |
| 開発`/travel-plans?test=empty` | Plan ListのEmpty | 同じList UI |
| 開発`/travel-plans?test=initial-error` | 初回失敗→Retry/Refresh→復旧 | ボタン位置とFocus |
| 開発`/travel-plans?test=refresh-error` | 正常→更新失敗2回→復旧 | 保持/消去/通知と次回成功 |
| 開発`?test=unknown` / 重複 | ケース未定義として拒否 | Fallbackで隠さない |
| 開発・本番の `/api/travel-plans` | 200 と同一の公開用サンプル5件 | 旧制御クエリ付きの呼び出しは 400 |
| 本番の `/?test=...`、`/travel-plans?test=...` | 通常表示 | Proxy による Test Page への振り分けは開発専用 |
| 両環境の内部 `/__test/...`、旧 `/api/dev/travel-plans` | 直接アクセスは 404 | テスト用の取得元は開発でのみ利用 |

**Browser検証:** 320 / 390 / 1440px、SSR→Hydration、Refresh / Back / Header Navigation、Short Viewport、通常/Reduced Motion、KeyboardとFocus、Toast表示中の更新ボタンの実マウス操作、HeaderへのFocus移動と旧Request Abort。開発・本番の通常画面を同じ条件で比較する。手動確認したものと自動化したものを区別する。

## 4. テストと境界

- **公開 Hook と Fake** — Repository を Provider に注入し、Hook が返す Operation を経由して取得結果、失敗理由、Abort を検証する。Provider 配下の再レンダー、Strict Mode、Case 変更時の寿命と状態破棄も検証する。
- **TravelPlanHttpApi:** Scenario/Attemptを送らないこと、HTTP 200 / 非2xx / Network failure / Abort / Invalid JSON、必要なResponse VerificationとCause保持を検証する。Fakeを使うUnit TestだけでHTTP経路の検証が済んだとみなさない。
- **Proxy/Test Page:** Rewrites、Query検証、直接Test URL拒否、開発/本番差、RSC Client Navigation、Server/Client Props Serializationを検証。
- **Server API** — 両環境の HTTP 200 と応答の一致、旧クエリの 400、旧パスの 404、中断時の応答を確認する。
- **Import Graph** — Domain の依存は Domain 内で閉じる。Hook モジュールの React / Provider 依存を許容し、具象データソースの選択は Page と Provider で行う。通常 Page と Client の推移的な参照にテスト用 Provider、Fake、サーバー Fixture が含まれないことを検証する。
- **QueryExecution回帰:** `data/error/isPending/isSuccess/isError/completedAt/failureId/refresh`の現行契約、同じErrorの個別失敗通知、Strict Mode、Abort、旧Completionの無視を維持。
- **一般検証:** `npm ci`、`npm run lint`、`npm run typecheck`、`npm test`、`npm run build`、`git diff --check`。実行した結果だけ記録。本番ビルドを起動して通常表示と Fixture の正常応答、内部 Test Page の 404 を実測する。本番の成果物で Fake と Client バンドル内の Fixture の隔離を確認する。

## 5. Commit構成とReview Gate

1. **初回の Context 移行と命名** — `src/features/travel-plans`の責務配置・TSX命名、既存Test更新。挙動変更を最小化。
2. **初回の HTTP Repository と Composition** — HTTP 取得と通常用の生成処理を分離。旧 Preview Wrapper を撤去。
3. **Server Fixture / API:** 通常のFixture応答と開発/本番Guard、Transport検証。既存のUI Ref fixtureは保存。
4. **Browser Test Harness:** `src/proxy.ts`、Test Page、Fake Repository、`?test=`、Scenario/Attempt撤去、Browser Case回帰。
5. **Documentation / Verification:** Architecture EvolutionのBefore/Afterを実装実態へ合わせ、Test/Browser結果、残件、Trade-offを記録。
6. **追加の構造整理** — Domain の契約、具象データソースの命名、コンポーネントと CSS の近接配置。
7. **追加の実行境界** — Page 単位の DI、公開 Hook と非公開 Class、既存 UI の回帰。
8. **追加の設計記録** — Page 単位 DI の図、移行表、検証を記録。
9. **通常経路の共通化** — 本番の暫定制限を除き、開発・本番の通常ページと API を共通化する。検証結果を記録し、新 HEAD を独立レビューする。

各段階は概念単位のCommitであり、修正・Reviewの必要性によって分けてよい。**PRは1つ、Squash禁止、Branchは維持、MergeはOwnerの明示承認が必要。** Initial Reviewable Deliverableが公開されたら最新`AGENTS.md` / `codex-orchestration.md`のReady規則を守り、重大Blockerと未検証項目を区別する。Ownerが明示したTask/PRの操作権限を超えない。

## 6. Scope外 / 後続候補

- 本番 Backend、認証、永続化、実 Transport DTO の正式契約
- `src/ui/components/TravelPlan/` への UI 移動は PR #16 で扱う。PR #15 では `TravelPlanSummary` を `domain/` に配置する。 [UI と Domain のスコープ](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/15#issuecomment-7127465154)
- 全Page共通のReact DI Container / Global Test Provider
- QueryExecution/CommandExecutionの汎用再設計、Query Cache、TanStack Query等への切替
- Headerの共通Layout移動（現行は画面ごとに配置し、Preview Queryの撤去後に必要なら別途評価）
- Place / Budgeting等、まだないKernel / Capabilityの先行生成
- 本番のPlace→Cover画像選択API化（現行UI Fixture用`plan-covers`は今回表示回帰を優先）
- 既存UI Reference / READMEの大幅改稿、無関係な一括Formatting

作業中に新しい問題を発見した場合、無関係なArchitecture変更を実装へ紛れ込ませず、**(1)現象 (2)原因と影響 (3)選択肢 (4)最小対応案**をPRに記録して範囲判断する。
