# UI Component Ownershipの独立 — Follow-up to PR #15

> **Status: Implementation authorized / not yet started.** Ownerの2026-11-24の判断で、このPR #16のUI分離は**PR #15のMergeを待たずに開始してよい**。ただしPR #15で追加したComponent構造が前提なので、**PR #15を一時BaseとするStacked PR**として実装し、両PRは別々にReview・Mergeする。これはPR #15をMergeする許可ではない。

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
    C2 --> P2["presentation/\nPresenters / ViewModels / Display Functions\n(必要なもののみ)"]
    U["ui/components/TravelPlan/"]
    U --> UI["HomeJourney / PlanList / PlanCard / Loading\nTSX + CSS Module"]
    UI --> D2
    UI -. "必要時のみ" .-> P2
    A["app/ Page Entry"] --> U
  end
```

### 予定の移動

```text
src/
  contexts/
    TravelPlanner/kernel/TravelPlan/
      domain/...
      usecases/...
      providers/...
      infrastructure/repositories/...
      presentation/           # 必要なPresenter / ViewModel / display rulesのみ
  ui/
    components/
      TravelPlan/
        HomeJourney/
          HomeJourney.tsx
          HomeJourney.module.css
          HomeJourneyShell.tsx  # 実際の表示Ownerを確認して配置
        PlanList/
          PlanList.tsx
          PlanList.module.css
        PlanCard/
          PlanCard.tsx
          PlanCard.module.css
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

- **React Componentと専用CSS ModuleのCo-locationを維持**。このPRは前のCo-locationを無駄にするものではなく、OwnerをContext外へ引き上げる段階。
- `HomeJourneyShell`等のWrapperはUI実装として移す。今の`src/components/MichiHeader`や共有`michi-shell.module.css`もUIに属するが、今回の移動で必須かは差分規模と再利用を見て判断し、無関係なUI全面整理を行わない。
- `selectHomeJourneyPlans`や`planCover`等は、純粋な表示選別・Projectionか、UI-localの素材選択・Component補助なのか意味を確認し、Presenter/Display Functionへ置くかComponent近接に留める。**全部を機械的にPresentationへ移さない**。必要性がない`presenters/` / `view-models/` / `constants/`等の空Directoryを作らない。
- 新たにDomain Entityを発明しない。既存`TravelPlanSummary`は`domain/TravelPlanSummary.ts`を維持する。将来、一覧特有のOutput Contractという判断に変わった場合は`usecases/outputs/`を別途評価するが**本PRでは移動しない**。
- 現行のProvider DI、`useTravelPlanListUseCase`（公開Hook＋private Classの同居）、HTTP Data Source、Fake Data Source、`?test=` / Proxy、共通Fixture API、QueryExecutionを変更しない。

## Import Boundaryと責務

```mermaid
flowchart TD
  App["app/ Route Page"] --> UI["ui/components"]
  App --> Providers["contexts/.../providers"]
  UI --> UC["contexts/.../usecases"]
  UI --> Present["contexts/.../presentation\n必要な場合"]
  UI --> D["contexts/.../domain\n表示型として必要な場合"]
  UC --> D
  Providers --> D
  Infra["contexts/.../infrastructure"] --> D
```

**禁止すべき依存:** Domain・UseCaseのApplication Operation Class・Infrastructureが`src/ui`へ依存すること。`presentation`のPresenter等もReact ComponentをImportしない。UIはContextとそのModelを使用してよいが、そのことはContext→UIという逆の所有を意味しない。

React HookやProviderは既存の選択（Page scope）を維持し、全機能共通のDI Container / Provider合成機構をこのPRで作らない。

## 実装と検証の進め方

1. **Preflight and stacked baseline:** PR #15の最新HEAD、main、PR #16のHEADとWorktree/Dirty Stateを確認し、現行`AGENTS.md`・`docs/agent/codex-orchestration.md`・`docs/agent/coding-rules.md`・`DESIGN.md`を読む。PR #15が未Mergeでも、#16へ**#15のHEADを通常のMerge Commit（Squash/Rebase/Force-pushなし）で取り込み**、PR #16のBaseを#15のBranchへ一時変更することで、**#15依存のUI移動を今から進めてよい**。PR #16の既存Plan Commitsを保持し、#15の未Commit/未公開の修正と競合しないようCoordinator同士の分担を確認する。#15が後から更新されたら、差分を精査し、安全なMerge Commitで#16に取り込む。
2. **Responsibility分類:** PR #15時点の`presentation/components/`、`HomeJourneyShell`、Helper/Styles、共有HeaderのImport Graphを列挙し、移動表を更新。
3. **Mechanical Move:** TSX/CSS Modulesを`src/ui/components/TravelPlan/`へCo-locateし、ImportとTest pathを更新。NextのConvention Fileは`app`に残す。不要なBarrelを追加しない。
4. **Presentation Functions:** 選別/画像割当等のHelperについて、具体的な責務とImport方向で位置を決める。表示ルールの変更と移動を混ぜない。
5. **Regression:** Lint/Typecheck/Node Test/Build、Import Graph、Home/Plan ListのSSR/Hydration、Dev/Production正常Fixture、`?test`ケース、Abort/Retry/Toast/Focus、Chromeの320/390/1440px・Reduced Motion・表示差分を実施。JSX/CSSを変更せず比較可能性を維持。検証不能項目を明示。
6. **Documentation:** 途中のContext内部Co-locationは「PR #15の当時の判断」として歴史に残し、今回なぜ分離したか、採用されたGrouping、実装Commit、検証結果、残課題を記録する。前段文書を「最初からUI分離が決まっていた」ように書換えない。

## 受入条件・Scope外

**受入:** Reactの実描画Component / 対応CSS Moduleが`src/ui/components/TravelPlan/`で所有され、Context内部の`presentation/`に画面TSXを残さない（意味ある例外は理由を明示）。Page・Test Page・Provider・QueryExecutionは同じ動作を維持。Domain→UI等の逆依存がない。CSS同一性と操作性を確認する。

**Scope外:** 本番Backend仕様、Fixtureデータ/HTTP APIの意味変更、RepositoryとUseCaseの再設計、新しいViewModel/Presenterの先行作成、UIデザインの刷新、無関係な共通Componentの一括リネーム、READMEの変更。

**本PRはPR #15を依存PRとするStacked PRとして今から実装可能。** #15がmainへMerge Commitで統合されたら、#16側に#15の最終HEADが取り込まれていることを確認し、PR #16のBaseをmainへ戻して**UI Ownership変更だけが差分になることを検証**する。PR #15のレビュー/修正・Mergeと、PR #16のMergeを混同しない。履歴は意味あるCommit単位に保ち、Squash/Rebase/Force-pushを禁止、Branchは削除しない。各PRのMergeにはOwnerの別途承認が必要。
