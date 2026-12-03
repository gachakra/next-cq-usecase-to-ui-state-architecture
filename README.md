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

### License（ライセンス）

本リポジトリは Architecture Reference Implementation であり、Open Source License は適用していません。

詳細は [LICENSE.md](LICENSE.md) を参照してください。
