# UI Component Ownershipの独立 — Follow-up to PR #15

> PR #15 は `ec8677c` で `main` に統合済み。PR #16 は既存の計画コミットを保持し、`5e580fd` でその `main` を作業ブランチに取り込んだ。PR の Base は `main`。 [確定した実装手順](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/16#issuecomment-7216735611)

## 設計判断

**業務概念と画面の関係は1:1ではない。** 1つの画面は複数Contextの情報やOperationを使い得る。逆に1つのContextは複数画面へPresentation用情報を提供し得る。そのため、Domain/Application OwnershipとReact UI Component Ownershipを同じDirectory構造で表す必要はない。

このNext Repositoryでは以下の責務を区別する。

- **`src/contexts/TravelPlanner/kernel/TravelPlan/`:** Domain Contracts / UseCase OperationとHook Boundary / Provider / Infrastructure / Presentation Modelと純粋なPresenter等。Contextは業務概念とApplication意味のOwner。
- **`src/ui/components/`:** React TSX、画面のInteraction・State-to-view接続、Accessibility、CSS Modules。UIは画面・表示責務のOwner。
- **`src/app/`:** Next App RouterのRoute Entry（`page.tsx`、`route.ts`等）。URL・Server/Client Boundary・必要なPage単位のDependency Scopeを構成する。
- **`src/query/`:** 既存のQuery Execution仕組み。今回は位置/意味を変えない。

ここで`src/ui/components/TravelPlan/`という区分名は**現時点のUI発見性のためのGrouping**であって、「全画面がTravelPlan Kernelだけに依存する」「ContextとUIが1:1」とは意味しない。

## Before / After — UI Ownerだけを変更する

```mermaid
flowchart LR
  subgraph Before["PR #15: UIとCSSはContext内でCo-locate"]
    C["contexts/TravelPlanner/kernel/TravelPlan"]
    C --> D["domain / usecases / providers / infrastructure"]
    C --> P["presentation/components/\nHomeJourney / PlanList / PlanCard / Loading"]
  end
  subgraph After["独立PR: 業務ConceptとReact UIを分離"]
    C2["contexts/TravelPlanner/kernel/TravelPlan"]
    C2 --> D2["domain / usecases / providers / infrastructure"]
    U["ui/components/TravelPlan/"]
    U --> UI["HomeJourney / PlanList / PlanCard / Loading\nTSX + CSS Module"]
    UI --> D2
    A["app/ Page Entry"] --> U
  end
```

### 移動後の配置

```text
src/
  contexts/
    TravelPlanner/kernel/TravelPlan/
      domain/...
      usecases/...
      providers/...
      infrastructure/repositories/...
  ui/
    components/
      TravelPlan/
        HomeJourney/
          HomeJourney.tsx
          HomeJourney.module.css
          HomeJourneyShell.tsx
          selectHomeJourneyPlans.ts
        PlanList/
          PlanList.tsx
          PlanList.module.css
        PlanCard/
          PlanCard.tsx
          PlanCard.module.css
          planCover.ts
        TravelPlanLoadingRegion/
          TravelPlanLoadingRegion.tsx
          TravelPlanLoadingRegion.module.css
        TravelPlanLoadingIndicator/
          TravelPlanLoadingIndicator.tsx
          TravelPlanLoadingIndicator.module.css
  app/
    (pages)/...
    (test-pages)/...
```

- React Component と専用 CSS Module は同じディレクトリに置いたまま、UI の責務を `src/ui/components/TravelPlan/` に移す。
- `HomeJourneyShell` は Home のヘッダーと子要素を組み立てるため `HomeJourney/` に配置する。`MichiHeader` と `michi-shell.module.css` は Home と Plan List が共有するため `src/components/` から利用する。
- `selectHomeJourneyPlans` の JST 選別と `planCover` の画像割り当ては、それぞれ HomeJourney と PlanCard が唯一のアプリ内利用元なので同じディレクトリに置く。移動で空になった Context 内の `presentation/` は取り除く。
- 新たにDomain Entityを発明しない。既存`TravelPlanSummary`は`domain/TravelPlanSummary.ts`を維持する。将来、一覧特有のOutput Contractという判断に変わった場合は`usecases/outputs/`を別途評価するが**本PRでは移動しない**。
- 現行のProvider DI、`useTravelPlanListUseCase`（公開Hook＋private Classの同居）、HTTP Data Source、Fake Data Source、`?test=` / Proxy、共通Fixture API、QueryExecutionを変更しない。

## Import Boundaryと責務

```mermaid
flowchart TD
  App["app/ Route Page"] --> UI["ui/components"]
  App --> Providers["contexts/.../providers"]
  UI --> UC["contexts/.../usecases"]
  UI --> D["contexts/.../domain\n表示型として必要な場合"]
  UC --> D
  Providers --> D
  Infra["contexts/.../infrastructure"] --> D
```

**禁止すべき依存:** Domain・UseCaseのApplication Operation Class・Infrastructureが`src/ui`へ依存すること。`presentation`のPresenter等もReact ComponentをImportしない。UIはContextとそのModelを使用してよいが、そのことはContext→UIという逆の所有を意味しない。

React HookやProviderは既存の選択（Page scope）を維持し、全機能共通のDI Container / Provider合成機構をこのPRで作らない。

## 実装と検証の進め方

1. **Preflight と main の取り込み** — PR #16 のリモート HEAD、最新 `main`、作業ツリー、現行の実装規則を確認する。PR #16 の既存計画コミットを保持して `main` を作業ブランチへ Merge Commit で取り込む。PR #16 の Base は `main` とする。
2. **Responsibility分類:** PR #15時点の`presentation/components/`、`HomeJourneyShell`、Helper/Styles、共有HeaderのImport Graphを列挙し、移動表を更新。
3. **Mechanical Move:** TSX/CSS Modulesを`src/ui/components/TravelPlan/`へCo-locateし、ImportとTest pathを更新。NextのConvention Fileは`app`に残す。不要なBarrelを追加しない。
4. **Presentation Functions:** 選別/画像割当等のHelperについて、具体的な責務とImport方向で位置を決める。表示ルールの変更と移動を混ぜない。
5. **Regression:** Lint/Typecheck/Node Test/Build、Import Graph、Home/Plan ListのSSR/Hydration、Dev/Production正常Fixture、`?test`ケース、Abort/Retry/Toast/Focus、Chromeの320/390/1440px・Reduced Motion・表示差分を実施。JSX/CSSを変更せず比較可能性を維持。検証不能項目を明示。
6. **Documentation:** 途中のContext内部Co-locationは「PR #15の当時の判断」として歴史に残し、今回なぜ分離したか、採用されたGrouping、実装Commit、検証結果、残課題を記録する。前段文書を「最初からUI分離が決まっていた」ように書換えない。

## 受入条件・Scope外

**受入:** Reactの実描画Component / 対応CSS Moduleが`src/ui/components/TravelPlan/`で所有され、Context内部の`presentation/`に画面TSXを残さない（意味ある例外は理由を明示）。Page・Test Page・Provider・QueryExecutionは同じ動作を維持。Domain→UI等の逆依存がない。CSS同一性と操作性を確認する。

**Scope外:** 本番Backend仕様、Fixtureデータ/HTTP APIの意味変更、RepositoryとUseCaseの再設計、新しいViewModel/Presenterの先行作成、UIデザインの刷新、無関係な共通Componentの一括リネーム、READMEの変更。

実装コミットと検証結果は設計変遷に記録する。PR #16 のマージ判断には Owner の別途承認が必要。 [設計変遷と検証結果](../architecture-evolution/travel-plan-context-and-test-routing.md#7-pr-16--react-ui-の責務を分離)
