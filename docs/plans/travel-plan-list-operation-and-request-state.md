# Travel Plan List — Application Operationと非同期取得管理の責務分離

> **Status: Draft / 設計比較から開始。** PR #11で導入したHome「旅のつづき」と既存Plan Listの開発用Previewを対象とする。変更理由と受入条件を記録するものであり、React Hook名、特定のStateライブラリ、Server/Client取得方式、将来の共通基盤の形を先に確定しない。

## 目的

`HomeJourney.tsx` と `plan-list.tsx` の取得処理には、Request開始、AbortController保持、Promise Completionの取扱い、Abort済み結果の無視、実行中Requestの解放、Unmount Cleanup、取得結果に応じた `setState()` が重複する。

今回は、**旅行プラン一覧を取得するApplication OperationをReactから独立させること**と、**React側で重複する非同期取得・状態管理を整理すること**を、一つの意味あるRefactoring Scopeとして扱う。

コード行数の削減ではなく、操作の意味、非同期処理の管理、UI Stateへの反映、画面固有のUI反応を追跡・テストしやすくする。

既存の動作と表示を変更せず、小さなVertical Sliceで設計を検証する。

## 1. 対象となる現行コード

- `src/features/travel-plans/HomeJourney.tsx`：初回取得と失敗後のRetry、Requestの参照とAbort、`HomeJourneyState`、JSTでのHome Preview選別、Toast・Focus・Navigation。
- `src/features/travel-plans/plan-list.tsx`：初回取得と手動Refresh、Requestの参照とAbort、`ListState`、既存Cardの取扱い、Overlay、Toast・Focus。
- `src/features/travel-plans/usePlanPreviewLoader.ts`：開発用APIへの`fetch()`、Scenario・Attempt計数、HTTP Error、Abort Signal。**HTTP Preview取得関数そのものはすでに両画面で共有**されている。
- `src/features/travel-plans/plan-list-preview.tsx`および関連Page、Preview Endpoint、テスト：依存の組立てと開発用の実行条件。

特に現行の両`load()`では、次の流れが混在している。

```text
開始操作
→ AbortControllerの生成と保持
→ loadPlans(signal)
→ Success / Failure / Abortの判定
→ setState()による取得状態の反映
→ Request参照の解放
→ UIのToast / Focus等の反応
```

**後でBefore / Afterを比較できるよう、既存実装の変更前Commitを保持する。** 現行実装の起点：[`PR #11`](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/11)（Merge Commit `e6ff6a7280a97c0226a1e0a407fe6c6865ec87de`）。履歴の改変やSquashをしない。

## 2. 分離したい責務

### Application Operation

- 「旅行プラン一覧を取得する」という操作を、ReactのHookやComponentから独立した、意味のあるUseCaseとして表現する。
- Promiseで成功結果・失敗を扱い、必要なCancellationの伝達方法とその契約を明確にする。
- Toast、Focus、Navigation、Reactの`useState`・`useEffect`等をUseCaseへ持ち込まない。
- 開発用PreviewのScenario / Attempt計数を本来のApplication Operationと混同しない。
- UseCaseのClass/Function形式、依存関係、HTTPの分離粒度は実際のCall Siteから判断する。特定のRepository/DI Containerは先行して作らない。

### 非同期RequestとReact Stateの管理

- Requestの開始、実行中識別、取消、Completion、Cleanupを共通の責務として設計する。
- 取得結果、Error、Loading等がUIから宣言的に利用でき、同じ意味のStateを各Componentにコピーして二重保持しないようにする。
- `AbortController`等の非表示の可変値と、描画に必要なStateを区別する。
- Unmount / Dependency変更 / Strict ModeのEffect Setup・Cleanup、同期的Throw、再実行・重複実行、Abort済みまたは古いCompletionの扱いを定義する。
- Request Identity、Concurrent Request、Retry、最新結果と実行中状態の関係を、現行要件に適した最小のContractとして説明する。汎用Query EngineやCache導入を前提にしない。

### Presentation / UI

- Home固有の最大3件選別と取得完了時のJST日付判定、`unavailable` / Empty / 対象なし / Retryの表示を維持する。
- Plan List固有の全件表示、手動Refresh、Loading Overlay、更新時の既存Cardの扱いを維持する。
- Toast、Focus復帰、Keyboard、Navigationなど、画面の命令的なUI操作はUseCaseへ入れない。
- 非同期取得結果を画面固有の別`useState`へ無条件にコピーするのではなく、共通のStateから表示を導出できるかを優先検討する。

## 3. 実装前の比較事項

次の案を現在のReact/Next.js Runtimeと2画面の具体的なCall Siteで比較し、短く根拠をPRに記載する。

1. Request開始・Abort・Completionだけ共通化し、画面側Stateを保つ案。
2. データ・Error・Loadingを含む小さなReact側取得管理を共有する案。
3. React/Next.jsの標準機構や既存依存を用いて、より単純に同じ要件を満たす案。

**優先して確かめる問い：**

- `HomeJourney`と`PlanList`から重複する`load()`および取得結果の`.then()/catch()`内の`setState()`を実質的に除けるか。
- Fetch／UseCaseとReact側の責務境界が説明でき、UseCaseをReactなしでテストできるか。
- 共有部がHome/Plan List固有のUIフラグやCallbackで肥大化せず、取得Stateを二重管理しないか。
- 初回Loading、Home Retry、Plan List Refresh、失敗後のData表示、古いResponseとAbort、Focus復帰について、採用方式のContractが明確か。
- Server Component初回取得や共有Cacheは今のPreviewに本当に必要か。後から選べる余地を残せるか。

専用Abstractionの名称は設計後に決める。**標準的でない名称を未定義のまま実装指示に持ち込まない。**

## 4. Previewの保持すべきContract

現在のPreview Endpoint / Fixtureは開発用であり、ProductionのHTTP DTO / 認証 / Backend契約を意味しない。

- Scenario別のNormal / Empty / Error / Refresh Errorを維持する。
- HTTP成功とHTTP失敗はAttemptとして計上し、Abort済み通信では既存の計数規則を維持する。
- 初回取得と再試行・Refreshで、既存の表示・Retry可否・Data保持／消去の違いを維持する。
- 開発専用Endpoint / Preview UIのProduction Guardを維持する。
- `TravelPlanSummary`の型と実HTTP ResponseのRuntime検証・DTO所有は本番Backend契約の課題として区別する。

## 5. 検証・受入条件

最低限、実装前に現在の動作を具体的なテストケースへ落とし込み、変更後に以下を確認する。

- Home / Plan Listの正常取得、空データ、Error、失敗後Retry、手動Refresh、繰り返し失敗と回復。
- HomeのJST日付境界、順序・最大3件、Plan Listの既存表示とOverlay。
- 更新中のData表示、更新失敗時の表示、重複実行、防止条件、古いCompletionの反映防止。
- Abort、Unmount、Navigation、依存変更、Strict ModeのEffect CleanupとPreview Attempt計数。
- Toastが意図せず重複せず、通知CloseとRetry/Refresh後のFocus復帰を含むKeyboard/Accessibilityが維持される。
- SSR / Hydration、各Page URL、Preview Endpointの開発限定動作、Production 404 Guard。
- UseCaseのReact非依存なUnit Testと、採用した非同期管理の主要State Transitionの自動検証を追加・拡充する。
- `npm run lint`、`npm run typecheck`、`npm test`、`npm run build`、必要なBrowser確認の実施結果と未実施項目を明記する。

現在のCoding Rulesを読み、FormatterはTaskに属するファイルへ限定して必要な場合に適用する。無関係な一括整形・UIデザイン変更を混ぜない。

## 6. 実装・レビューの進め方

1. 現行の依存とState Transitionを記録し、選択肢を比較する。決定事項と未決事項を明確にする。
2. Application Operationの責務境界を小さく導入し、取得実装とPreview専用Mechanismの関係を整理する。
3. 非同期取得の管理を整え、Home / Plan Listへ段階的に適用する。各画面固有のUI処理は残す。
4. State遷移・Abort・Strict Mode・Retry/Refreshの自動テストを強化し、実Browserの回帰を確認する。
5. 設計上の理由・代替案・後続課題をPRに記録し、意味のある単位でCommitする。

**対象外：** 本番Backend・認証・保存系、汎用Query Cache/Invalidation、未要求のServer取得への全面移行、全Appに共通する非同期Framework、無関係なUI/CSS改変。

関連する先行検討：[`docs/plans/plan-list-follow-ups.md`](./plan-list-follow-ups.md) の§2・§3・§5・§6・§7。

この文書は具体的な改修方針の議論起点であり、Reviewerの独立評価や実装検証結果を代替しない。
