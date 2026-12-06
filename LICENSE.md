# ライセンスと利用条件

本リポジトリは、Architecture の設計・実装・検証を目的とした Reference Implementation です。

ソースコードを公開していますが、自由な再利用・再配布を認める Open Source License は適用していません。以下の条件に従い、限定された利用を許可します。

## 1. 利用許諾

個人・法人、商用・非商用の別を問わず、学習・研究・技術的評価・実験を目的とする場合に限り、本リポジトリの Clone、ローカル環境での閲覧・実行、およびソースコード・ドキュメントの改変を許可します。

また、本リポジトリで公開する Architecture の設計思想などを参考に、独自のソフトウェアやドキュメントを設計・作成・利用することは、商用・非商用を問わず制限しません。

### GitHub における Fork

GitHub の利用規約に基づく Fork を認めます。また、学習・研究・評価・実験・問題調査・本リポジトリへの改善提案を目的とした Fork 内での改変・公開を許可します。

この追加許諾は、上記の目的および GitHub 上の当該 Fork の範囲に限ります。

## 2. 再利用制限

本リポジトリ独自の著作物について、商用・非商用を問わず、他の製品・プロジェクトへの複製・流用・翻案・組み込み、および再配布を許可しません。

第1項の利用許諾には、本リポジトリのアプリケーションを実際の業務で運用すること、または第三者向けの製品・サービスとして提供することは含まれません。

対象となる著作物には、ソースコード、UI、`AGENTS.md`、`DESIGN.md`、`docs/` 以下の Architecture Specification・計画文書・設計資料、図版その他の著作物を含みます。

生成 AI その他の自動化手段を用いる場合も、本リポジトリ独自の著作物の複製・翻案や、その表現を含む成果物の利用には、同じ条件が適用されます。

ただし、第1項に定める範囲内での利用、GitHub の利用規約に基づく利用、および第4項に定める第三者ライセンスや法令に基づく利用については、この限りではありません。

## 3. 将来のライブラリ公開

将来的に、汎用的な Framework / Support の一部を独立したライブラリとして切り出し、MIT License などの再利用可能なライセンスで公開する可能性があります。

別途ライセンスを付与して公開した場合には、その公開対象とライセンス条件に従います。

## 4. 第三者の著作物および法令上の例外

本利用条件は、本リポジトリの権利者が許諾できる著作物に適用されます。

第三者由来のコード・ドキュメント・素材については、それぞれのライセンス条件が適用され、本利用条件によってその許諾を制限するものではありません。

第三者ライセンス表示の例：

- [Epic Spinners — MIT License](docs/ui-reference/plan-list/licenses/epic-spinners-MIT.txt) — Loading Indicator および UI Reference
- [vue3-toastify — MIT License](docs/ui-reference/plan-list/licenses/vue3-toastify-MIT.txt) — UI Reference（[Home Journey 側の表示](docs/ui-reference/home-journey/licenses/vue3-toastify-MIT.txt)）
- [react-toastify — MIT License](licenses/react-toastify-MIT.txt) — `src/ui/support/feedback/NotificationClose.tsx` の Close Icon および UI Reference 内の Close / Error Icon（vue3-toastify と共通する SVG Path Data）
- [Lucide — ISC License](licenses/lucide-refresh-cw-ISC.txt) — `public/plan-list/refresh-cw.svg` および UI Reference 内の同アイコン

また、適法な引用を含め、著作権法その他の法令に基づき許可される利用を制限するものではありません。

## 5. 著作権、無保証および免責

Copyright © 2026 gachakra.

本リポジトリ独自の著作物に関する権利は、正当な権利者に帰属します。第三者由来の著作物については、それぞれの権利者およびライセンス条件が適用されます。

本リポジトリは、Architecture の研究・評価を目的とする Reference Implementation として、現状有姿で提供されます。適用される法令により認められる範囲で、正常動作、安全性、特定目的への適合性、継続的な保守などを保証しません。

本リポジトリに含まれる AI Agent 向けの指示、設定、スクリプトおよび自動化機構を利用する際の実行環境、権限、認証情報および操作内容については、利用者自身の責任で確認・管理するものとします。

第三者による Fork や改変版は、権利者および管理者による検証・保証の対象には含まれません。

適用される法令により認められる範囲で、本リポジトリおよびその改変版の利用または利用不能に起因して生じた損害について、権利者および管理者は責任を負いません。
