# Query Framework と共有 UI Layout の Ownership

> PR #17 の Application Shell 実装 `cd556328efb6311cc5eb1c85ba0e7465b5eea814` を基点とする後続 Refactoring。PR #17 の Merge 前に独立して着手するため、一時的に #17 Branch を Base とする。#17 / #18 の Merge 後、最新 main を Merge Commit `21f1c93bcd399e47dd8f97004e0c6a6cbaa38095` で取り込み、Base を main へ変更した。

## 設計判断

最上位の `src/query/` は特定の業務概念・画面ではなく、Application Operation の非同期実行を React の State に接続する再利用可能な Mechanism である。分類の粒度を `contexts/`、`ui/`、`server/` 等と揃えるため、既存の Query 関連ファイルを `src/framework/query/` にまとめる。

#17 は共有 Header / Footer / Toast を Root Layout で構成した。後続の本変更では、まだ `src/components/` に残っていたアプリ固有の Header と Shell の CSS を `src/ui/layouts/Shell/` へ移す。実際の共有 Shell composition を `Shell` が所有し、Next の `app/layout.tsx` は Convention File として html / body / metadata、Shell の利用を担う。Root Layout および Shell を Client Component 化しない。

## 命名の決定

当初の移動先は `ui/layouts/MichiShell/` だったが、Owner との協議により製品名や `App` を名前に重ねず、所属する Layout の Directory で文脈を表現する。共有画面構成は `Shell`、その内部の Header は `Header`、anchor ID の定数は `headerId` とし、Filename と Export を一致させる。これは Layout の責務に基づく局所的な命名判断であり、Domain / UseCase や製品の Visual Identity に一律適用しない。DOM ID (`michi-header`) と既存 CSS custom property の契約、表示上の Michi ブランドは変更しない。

## After

```text
src/
  app/
    layout.tsx
    _composition/createNavigation.tsx
    (test-pages)/TestNavigation.tsx
  framework/
    query/
      QueryExecution.ts
      QueryInvocationOptions.ts
      useQueryExecution.ts
  ui/
    layouts/
      Shell/
        Shell.tsx
        Header.tsx
        Navigation.tsx
        NavigationLinks.tsx
        headerId.ts
        Shell.module.css
    components/
      TravelPlan/...
    parts/
      LoadingRegion/...
      LoadingIndicator/...
    support/
      feedback/...
  contexts/...
  server/...
```

- `ui/layouts/` は具体的な共有画面構成、`ui/components/` は機能・表示単位、`ui/parts/` は業務非依存の描画部品、`ui/support/` は既存の表示支援機構を所有する。すべての UI に同じ分類を機械的に強制するものではない。
- `Shell` は #17 の Header、ToastContainer、children、Footer の構成を維持する。追加の DOM wrapper、Toast Store、Page Provider、Query State は導入しない。
- Home / Plan List は Header の anchor ID のみを参照し、Header 本体や Shell composition を import しない。Loading Part はアプリ固有の Header を直接知らない。
- `QueryExecution`、`QueryInvocationOptions`、`useQueryExecution` の内容・公開 API・State/Abort/Failure/Strict Mode の意味は変更しない。Context 内 UseCase の Query 型への既存依存を保ち、Framework から Context / UI への依存を追加しない。
- #17 の公開 URL / dev-only test routing、通常 API / Fixture、Toast の寿命・Focus、Loading の挙動を維持する。Header の Navigation と Active State の追加決定は次節に従う。将来の Command / Cache / Form / Backend を追加しない。

## 2026-12-01 — Navigation の Composition と Test Harness の分離

当初は Header から環境依存処理を除去し、hydration 後に Active State を確定する案を実装した。しかし通常画面の SSR 時の Active まで失われるため、Owner と協議し、環境別の Component を Composition Root で生成して Props で注入する案に変更した。

- `src/app/_composition/createNavigation.tsx` は Server-only Factory。開発環境では `app/(test-pages)/TestNavigation.tsx` を動的 import して ReactNode を生成し、それ以外では通常の `Navigation` を生成する。環境判定は Factory に閉じる。Root Layout は生成済み ReactNode を `Shell` 経由で Header の `navigation` Props へ渡す。関数・Component Type 自体を Client Props として渡さない。
- 通常 `Navigation` は `usePathname()` をそのまま使用する。開発専用 `TestNavigation` は Test Route 所有の `toPublicTravelPlanPathname()` で内部 Rewrite 先を公開 Pathname に揃える。共通の `NavigationLinks` が渡された公開 Pathname から Active と Link を宣言的に描画する。
- Header と Shell は Navigation の生成・環境・Rewrite・Test Case を知らない。通常 Navigation も Test Harness に依存しない。従来の hydration 後まで Active を遅延させる Hook は撤回し、通常時と既知の Test Rewrite で SSR から Active を表示する構成を選ぶ。
- Link は常に通常の公開 URL（`/`、`/travel-plans`、`/places`）。前回決めた `?test=` を通常 Navigation へ持ち越さない方針は維持する。Proxy の Rewrite、内部 Test Page、Fake Data Source、Production Guard、再試行は変更しない。
- Import Graph Test と公開 Pathname の正規化 Test を追加・更新。SSR HTML、hydration warning の有無、SPA navigation、Back / Forward、通常 Link から Test Case を離脱する挙動、Production の開発用 Module の非利用は実環境で確認する。既知の Rewrite 以外に対する一般的な hydration 保証はしない。
- 参考: [Next.js usePathname — Avoid hydration mismatch with rewrites](https://nextjs.org/docs/app/api-reference/functions/use-pathname#avoid-hydration-mismatch-with-rewrites)、[Server and Client Components — Interleaving](https://nextjs.org/docs/app/getting-started/server-and-client-components#interleaving-server-and-client-components)。

## 実装と検証

- [Query の移動](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/01d58d376a6043eb44ed493aa43cca573bfc5060)
- [共有 Shell の整理](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/c67e529f78e31fe3715f7d706dfd2d95e5bcae00)
- 移動時点の Query 3ファイル、Header / CSS / ID の3ファイルは #17 の基準 SHA と Git Blob が同一。Header はその後、本書の Navigation 分離に沿って変更した。Home / Plan List / UseCase の変更は import path のみ。旧ディレクトリの対象ファイルは削除済み。
- Node Test の import path を追随させ、Import Graph Test に Framework の独立性と Root Layout の共有 Shell 利用を確認するケースを追加した。
- この記録時点で実行環境からの repository checkout が利用できず、npm ci / lint / typecheck / Node Test / build / Browser / IntelliJ CLI の実行は未実施。CI、独立 Review、#17 Merge 後の最終統合検証をもって判断する。
- #17 / #18 自体は本作業で変更しない。#17 が更新された場合は最終実装を優先しつつ新 PR 側で Merge Commit により取り込み、import path と Shell 境界を整合する。Merge、Branch 削除、Rebase、Force-push は行わない。Merge は Owner の別途承認を必要とする。

## 関連する履歴

- [Query Execution の設計変遷](travel-plan-query-execution.md)
- [Context・Test Routing・UI Ownership の設計変遷](travel-plan-context-and-test-routing.md)
- [PR #16 の UI 分離計画（当時の配置）](../plans/travel-plan-ui-ownership-separation.md)
- [PR #17 の Application Shell 計画](../plans/michi-application-shell.md)

これらに残る `src/query/`、`src/components/` は各段階の配置を記録したものであり、今回の移動後の配置を表すものではない。
