# Next.js CQ-Separated UseCases to UI-Oriented State Architecture

*A living reference implementation of CQ-separated use cases and UI-oriented state architecture.*

```mermaid
flowchart TD
    QUERY["QueryUseCase<br/>imperative read operation"] --> QEXEC["useQueryExecution<br/>React Hook"]
    COMMAND["CommandUseCase<br/>imperative mutation request"] --> CEXEC["useCommandExecution<br/>React Hook"]
    QUERY -.->|"Promise-based I/O (via Repository when needed)"| IOB["Infrastructure / Transport<br/>HTTP DTO + Zod boundary"]
    COMMAND -.->|"Promise-based I/O (via Repository when needed)"| IOB
    QEXEC --> QOUT["Query Execution Output<br/>State Snapshot"]
    CEXEC --> COUT["Command Execution Output<br/>State Snapshot + Completion"]
    QOUT -->|"State Snapshot / render"| UI["Declarative UI"]
    COUT -->|"State Snapshot / render"| UI
    QOUT -.->|"State / UI Effect"| REACTION["Imperative UI reaction<br/>toast / navigation / focus"]
    COUT -.->|"Invocation Completion / watcher"| REACTION
```

**命令的な UseCase をシームレスに UI へ接続し、宣言的に扱うための Next.js / React / TypeScript Architecture Reference Implementation です。** 旅行プランの管理アプリを題材としています。

UseCase は Query と Command に分かれますが、どちらも Reactive State へ適応され、UI からは一貫した語彙で扱えます。

また、このリポジトリは、ミニマルなアプリから大規模な開発までを見据えた構造の実現に挑戦しています。

小さく始められる柔軟性を持ちながら、多様なフロントエンドの責務をどのように分類するか、拡張に対しても整合性を損なわず、破綻を招かない一貫したルールをアプリケーション全体でいかに確立できるかを、実際の実装と検証を通して探求する試みでもあります。

さらに、AI 時代における Architecture のあり方を考えるとともに、AI Agent を活用した開発プロセスそのものも検証の対象とし、開発ルールやドキュメントの整備、計測・分析を通じて継続的な改善を行っています。

本リポジトリは開発開始からまだ日が浅く、発展途上にあります。より広範な Architecture の実装に関心のある方は、次に紹介する [Nuxt 版](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture) もご覧ください。

## Nuxt version（Nuxt 版）

先行して開発している [Nuxt 4 版](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture) もあります。

Nuxt 版では、UseCase と UI の接続だけでなく、DDD / Clean Architecture の考え方をベースとした責務・境界・依存関係の整理や、フロントエンド固有の責務の分類など、フロントエンド全体の構造のあり方についても探求しています。また、小規模ながらもアプリケーションとして一定の機能を備えていることに加え、ADR や Planned / Proposal などのドキュメントも数多く含まれており、より充実した内容となっています。

本リポジトリでは、UseCase からその背後の Domain / Repository / HTTP Boundary に至るまでの実装を Nuxt 版からほとんどそのまま移植し、Framework 間での可搬性を検証しています。

一方で、UseCase と UI を接続する仕組みは React / Next.js の特性に応じて独自に発展しており、共通する設計思想のもと、それぞれの Framework の特性に応じて Architecture がどのように発展していくのかも楽しみなところです。

可搬性に関しては、現時点では良好な結果が得られています。また、両実装の知見は相互に還元されることも多く、共通する設計思想を出発点としながら、異なる Framework での実践を通じて、その設計思想自体もさらに深めていきたいと考えています。

## Core idea（中心となる考え方）

UseCase は Query と Command に分かれますが、どちらも命令的な Application Operation であり、React の State API や UI 操作に依存しません。それぞれの実行特性に応じた Execution が、実行結果や進行状態を UI 向けの State へ適応します。

UI は取得結果・実行中の表示・操作可否等を Execution State から宣言的に導出し、Toast・画面遷移・Focus 等の命令的な UI 操作は必要な Reaction として扱います。Command の個々の実行完了と表示用 State Snapshot は区別します。

Query と Command の異なる実行特性を尊重しながら、UI から一貫した考え方で扱えるようにすることを目的としています。通信や送受信 Schema、Error の意味変換は、原則として UseCase とその背後の適切な Boundary に配置します。

詳細は [移植記録](docs/plans/travel-plan-create-migration-record.md) と [Command Execution の設計変遷](docs/architecture-evolution/travel-plan-command-execution.md) を参照してください。

## Example application（サンプルアプリケーション）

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
