# Next.js CQ-Separated UseCases to UI-Oriented State Architecture

*A living reference implementation of CQ-separated use cases and UI-oriented state architecture.*

```mermaid
flowchart TD
    QUERY["QueryUseCase<br/>imperative read operation"] --> QEXEC["useQueryExecution<br/>React Hook"]
    COMMAND["CommandUseCase<br/>imperative mutation request"] --> CEXEC["useCommandExecution<br/>React Hook"]
    QUERY -.->|"Promise-based I/O (via Repository when needed)"| IOB["Infrastructure / Transport<br/>HTTP DTO + Zod boundary"]
    COMMAND -.->|"Promise-based I/O (via Repository when needed)"| IOB
    QEXEC --> QSTATE["Query State Snapshot"]
    CEXEC --> CSTATE["Command State Snapshot"]
    QSTATE -->|"render / derived state"| UI["Declarative UI"]
    CSTATE -->|"render / derived state"| UI
    QSTATE -.->|"UI-side Effect when needed"| REACTION["Imperative UI reaction<br/>toast / navigation / focus"]
    CEXEC --> COMPLETION["Invocation-specific Completion"]
    COMPLETION -->|"useCommandExecutionWatcher"| REACTION
```

**命令的な UseCase をシームレスに UI へ接続し、宣言的に扱うための Next.js / React / TypeScript Architecture Reference Implementation です。**

現在は、旅行プランの一覧取得や新規作成といった限られた機能を通じて、Query / Command の基本的な実行モデルと UI への接続を実装・検証しています。Architecture の適用範囲もアプリケーションの機能も、まだ発展途上です。

先行して開発している [Nuxt 4 版](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture) もあります。

Nuxt 版では、UseCase と UI の接続だけでなく、DDD / Clean Architecture の考え方をベースとした責務・境界・依存関係の整理や、フロントエンド固有の責務の分類、小さなアプリから大規模な開発までを見据えた構造のあり方についても探求しています。

## Relationship with the Nuxt version（Nuxt 版との関係）

どちらも旅行プランを題材とした同じアプリケーションを実装していますが、単純な移植ではありません。

始めは Nuxt 版から抽出した HTML / CSS の UI リファレンスと機能仕様のみを AI Agent に渡し、Nuxt 側の Architecture の存在は知らせずに、Next.js / React における設計・実装を任せるところからスタートしました。

その過程で生じた課題を解決するために軌道修正を行ってきましたが、結果的に Nuxt 版で培ってきた設計思想や責務分離が、Next.js / React においても有用であると考えられるケースが増えてきました。

そこで旅行プランの新規作成を題材に、設計思想だけでなく、**UseCase からその背後の Domain / Repository / HTTP Boundary に至るまで、対象機能に必要な実装コードそのものを Nuxt 版から原則として直接移植する試み**を行いました。Framework に依存しない型・責務・値や Error の意味契約・対応する Test を維持しつつ、未実装機能の除外や DI・HTTP Transport・Server 環境等の必要な適応を行い、Next.js / React 上の実際の新規作成 UI と保存・一覧取得を通じて動作を確認しています。

一方、UseCase を UI に接続する Execution や UI State の管理は、React の State Snapshot / Render / Commit / Subscription といった実行モデルに適応させています。両 Framework の実行状態があらゆる条件で同じ意味を持つわけではありません。直接移植の詳細は [移植記録](docs/plans/travel-plan-create-migration-record.md)、React 固有の制約と実装上の判断は [Command Execution の設計変遷](docs/architecture-evolution/travel-plan-command-execution.md) を参照してください。

共通する設計思想を持ちながらも、それぞれの Framework の特性に応じて、両 Architecture がどのような独自の発展を遂げていくのかも、このリポジトリにおける探求の一つです。

また、Next.js 版で得られた知見を Nuxt 版にも還元し、双方の Architecture の改善につなげていきます。

より広い機能や責務を扱う先行実装と設計思想の詳細に関心のある方は、Nuxt 版もご覧ください。

## Core idea（中心となる考え方）

UseCase は Query と Command に分かれますが、どちらも命令的な Application Operation であり、React の State API や UI 操作に依存しません。それぞれの実行特性に応じた Execution が、実行結果や進行状態を UI 向けの State へ適応します。

UI は取得結果・実行中の表示・操作可否等を Execution State から宣言的に導出し、Toast・画面遷移・Focus 等の命令的な UI 操作は必要な Reaction として扱います。Command の個々の実行完了と表示用 State Snapshot は区別します。

Query と Command の異なる実行特性を尊重しながら、UI から一貫した考え方で扱えるようにすることを目的としています。通信や送受信 Schema、Error の意味変換は、原則として UseCase とその背後の適切な Boundary に配置します。

## Example application（サンプルアプリケーション）

旅行プランを管理するアプリケーションを題材に、Architecture の実装と検証を行っています。

現在の実装は Home・旅行プラン一覧の取得と表示、旅行プランの新規作成（基本情報）、入力検証、HTTP を介した保存、実行状態に応じた UI 制御と Error Handling 等に限られます。Detail / Edit、訪問予定や予算管理などはまだ実装していません。保存先は一時的なデータストアであり、本番運用に必要な永続化・認証・利用者分離等は別の課題です。

### Setup（セットアップ）

`.node-version` に合わせて Node.js を使用します。

```bash
npm ci
npm run dev
```

開発サーバーは通常 `http://localhost:3001` で起動します。

### Next steps（今後の実装・検証予定）

現時点では次の順序を主な候補としています。実装や検証を通じて必要に応じて見直します。

1. Detail / Edit — ID に基づく取得、編集 Form と Query / Command の協調、更新後の同期。
2. Execution の比較検証 — 現行 CQ Execution と TanStack Query 等、必要に応じて Next.js の Server-side 取得・再検証機構との比較。採用・置換は未決。
3. Home の地域選択と Create への引継ぎ — 共通 Widget と画面間の入力 State。
4. Visit / Place、Budgeting 等 — 複数 Query / Kernel / Capability の責務と Composition。
5. Analytics 等 — Context を越える機能の実装と検証。

Nuxt 版と機能を揃えることだけを目的とせず、それぞれの実装から得られる知見を相互に還元しながら Architecture を発展させます。

## AI Agent Infrastructure（AI Agent 開発基盤）

本リポジトリでは、Application Architecture に加え、AI Agent を活用した開発プロセスそのものも研究・検証の対象としています。

サブエージェントによる協業や、GitHub Actions Workflow を介した Bot による投稿・開発操作などを行っており、それらを支える開発基盤も公開しています。

こうした仕組みについては、安全性や情報の保護、権限管理、意図しない操作の防止にもできる限り留意し、継続的な検証と改善を行っていますが、これらは本リポジトリの開発環境と運用方針に合わせて構成されているため、利用する AI Agent や実行環境によって、動作や安全性が異なる可能性があります。

Clone や、特に Fork したリポジトリで AI Agent を初めて利用する際は、まずは外部サービスへの書き込み権限や認証情報を与えない独立した環境で、動作確認をすることをおすすめします。

利用条件および免責事項については [LICENSE.md](LICENSE.md) を参照してください。

## License & Contact（ライセンスとお問い合わせ）

本リポジトリは Architecture Reference Implementation であり、Open Source License は適用していません。

詳細は [LICENSE.md](LICENSE.md) を参照してください。

開発参加やお問い合わせについては [CONTRIBUTING.md](CONTRIBUTING.md) をご覧ください。
