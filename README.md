# Next.js CQ-Separated UseCases to UI-Oriented State Architecture

*A living reference implementation of CQ-separated use cases and UI-oriented state architecture.*

**命令的な UseCase をシームレスに UI へ接続し、宣言的に扱うための Next.js / React / TypeScript Architecture の設計・実装・検証を進めています。**

まだ開発の初期段階にあり、Architecture・アプリケーションともに発展途上ですが、\
先行して開発している [Nuxt 4 版](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture) があります。

Nuxt 版では、UseCase と UI の接続だけでなく、DDD / Clean Architecture の考え方をベースとした責務・境界・依存関係の整理や、フロントエンド固有の責務の分類、小さなアプリから大規模な開発までを見据えた構造のあり方についても探求しています。

### Relationship with the Nuxt version（Nuxt 版との関係）

どちらも旅行プランを題材とした同じアプリケーションを実装していますが、単純な移植ではありません。

始めは Nuxt 版から抽出した HTML / CSS の UI リファレンスと機能仕様のみを AI Agent に渡し、Nuxt 側の Architecture の存在は知らせずに、Next.js / React における設計・実装を任せるところからスタートしました。

その過程で生じた課題を解決するために軌道修正を行ってきましたが、結果的に Nuxt 版で培ってきた設計思想や責務分離が、Next.js / React においても有用であると考えられるケースが増えてきており、随時適用しながら Architecture を発展させているところです。

共通する設計思想を持ちながらも、それぞれの Framework の特性に応じて、両 Architecture がどのような独自の発展を遂げていくのかも、このリポジトリにおける探求の一つです。

現時点でより発展した Architecture の実装や設計思想の詳細に関心のある方は、Nuxt 版をご覧ください。

### AI Agent Infrastructure（AI Agent 開発基盤）

本リポジトリでは、Application Architecture に加え、AI Agent を活用した開発プロセスそのものも研究・検証の対象としています。

サブエージェントによる協業や、GitHub Actions Workflow を介した Bot による投稿・開発操作などを行っており、それらを支える開発基盤も公開しています。

こうした仕組みについては、安全性や情報の保護、権限管理、意図しない操作の防止にもできる限り留意し、継続的な検証と改善を行っていますが、これらは本リポジトリの開発環境と運用方針に合わせて構成されているため、利用する AI Agent や実行環境によって、動作や安全性が異なる可能性があります。

Clone や、特に Fork したリポジトリで AI Agent を初めて利用する際は、まずは外部サービスへの書き込み権限や認証情報を与えない独立した環境で、動作確認をすることをおすすめします。

利用条件および免責事項については [LICENSE.md](LICENSE.md) を参照してください。

### License & Contact（ライセンスとお問い合わせ）

本リポジトリは Architecture Reference Implementation であり、Open Source License は適用していません。

詳細は [LICENSE.md](LICENSE.md) を参照してください。

開発参加やお問い合わせについては [CONTRIBUTING.md](CONTRIBUTING.md) をご覧ください。
