# Query Framework と共有 UI Layout の Ownership

> PR #17 の Application Shell 実装 `cd556328efb6311cc5eb1c85ba0e7465b5eea814` を基点とする後続 Refactoring。PR #17 の Merge 前に独立して着手するため、一時的に #17 Branch を Base とする。#17 の Merge 後に最新 main を取り込み、Base を main へ戻した上で差分と統合後の検証を確認する。

## 設計判断

最上位の `src/query/` は特定の業務概念・画面ではなく、Application Operation の非同期実行を React の State に接続する再利用可能な Mechanism である。分類の粒度を `contexts/`、`ui/`、`server/` 等と揃えるため、既存の Query 関連ファイルを `src/framework/query/` にまとめる。

#17 は共有 Header / Footer / Toast を Root Layout で構成した。後続の本変更では、まだ `src/components/` に残っていたアプリ固有の Header と Shell の CSS を `src/ui/layouts/MichiShell/` へ移す。実際の共有 Shell composition を `MichiShell` が所有し、Next の `app/layout.tsx` は Convention File として html / body / metadata、Shell の利用を担う。Root Layout および Shell を Client Component 化しない。

## After

```text
src/
  app/
    layout.tsx
  framework/
    query/
      QueryExecution.ts
      QueryInvocationOptions.ts
      useQueryExecution.ts
  ui/
    layouts/
      MichiShell/
        MichiShell.tsx
        MichiHeader.tsx
        michiHeaderId.ts
        michi-shell.module.css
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
- `MichiShell` は #17 の Header、ToastContainer、children、Footer の構成を維持する。追加の DOM wrapper、Toast Store、Page Provider、Query State は導入しない。
- Home / Plan List は Header の anchor ID のみを参照し、Header 本体や Shell composition を import しない。Loading Part はアプリ固有の Header を直接知らない。
- `QueryExecution`、`QueryInvocationOptions`、`useQueryExecution` の内容・公開 API・State/Abort/Failure/Strict Mode の意味は変更しない。Context 内 UseCase の Query 型への既存依存を保ち、Framework から Context / UI への依存を追加しない。
- #17 の公開 URL / dev-only test routing、通常 API / Fixture、Toast の寿命・Focus、Loading の挙動を維持する。Header の Navigation と Active State の追加決定は次節に従う。将来の Command / Cache / Form / Backend を追加しない。

## 2026-12-01 — Header の Navigation と Test Harness の分離

- 共有 Header が `NODE_ENV`、`useSearchParams`、開発専用 Route Path、TravelPlan の Test Case 検証に依存しない構造へ変更する。環境別 Link Component や Test 用 URL の再構成を通常 UI に持ち込まない。
- Header の各 Link は常に通常の公開 URL（`/`、`/travel-plans`、`/places`）を指す。開発用 `?test=` は明示的な Test Case の入口であり、通常 Navigation では引き継がない。同じ画面の Navigation Link からも通常画面へ戻れる。
- Proxy、内部 Test Page、Fake Data Source、Production Guard は変更しない。Test Case 内の再試行・再取得は従来どおり同じ Fake Data Source を使用する。
- Active State は hydration 完了後の `usePathname()` から直接導出する。Rewrite により Server と Client の Pathname が異なる場合の対策として、SSR と初回 hydration の HTML では全 Link の `aria-current` を未確定とする。初回 Client 描画後に公開 URL に従って Active State が付く。これは SSR 時の Active 表示よりも通常 UI の独立性と hydration の整合性を優先する意図的な変更であり、Pathname を独立した State に転記しない。
- 参考: [Next.js usePathname — Avoid hydration mismatch with rewrites](https://nextjs.org/docs/app/api-reference/functions/use-pathname#avoid-hydration-mismatch-with-rewrites)、[React useSyncExternalStore — Adding support for server rendering](https://react.dev/reference/react/useSyncExternalStore#adding-support-for-server-rendering)。
- Header の import graph が Layout 内部と React / Next Navigation に閉じることを Test で確認する。統合後には通常 dev / production、開発用 Test URL の直接表示、hydration 後の Active、通常 Link による Test Case からの離脱、Back / Forward、再試行、直接内部 URL の Guard、hydration warning の有無を実 Browser で検証する。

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
