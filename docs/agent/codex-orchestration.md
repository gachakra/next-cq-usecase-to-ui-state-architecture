# Codex Coordination — Next.js Repository

## Purpose and authority

本書は Root Codex Coordinator と Task 単位の Developer / Reviewer / Designer の協働を定める。目的は独立した技術判断、意味のある Review、確実な引継ぎを、不要な調整・重複調査を抑えて実現すること。Agent 数や Review 回数の最大化ではない。

[`AGENTS.md`](../../AGENTS.md) は Repository 全体の行動規則・Security、[`DESIGN.md`](../../DESIGN.md) は製品の外観・操作指針を所有する。製品仕様、UI Reference package、ユーザー判断、実際の Runtime 挙動が機能要件を定める。**本書は Application Architecture、Component 境界、State 管理 Library、将来の移行経路を指定しない。** Agent 運用規則によって表示用 Fixture を Backend Contract にしない。

Coordinator は実装・Review を委譲できるが、他 Agent の GitHub Identity を取得したり、専門 Role の独立した指摘を創作したりしない。Analyst は自動起動せず、ユーザーの明示依頼時だけ起動する。

## Checkout preflight and first user-facing report

実装・修正・通常の開発検証を開始または再開する前に、Coordinator は Client に表示された Folder が Repository だと仮定せず、**実際の Checkout** を確認する。Worktree root（`git rev-parse --show-toplevel`）、Branch または Detached HEAD、完全な Commit SHA、追跡済み・未追跡の変更、対象 PR の Remote HEAD、最新の取得済み `main`、既存作業を調べる。Worktree と別 Clone は同じではない。実際の環境と、ユーザーがローカルからアクセス可能かを特定する。

Coordinator は**最初のユーザー向け状態報告で、次の見出し・項目名・順序を使うこと。** Placeholder ではなく実測値で報告する。

```text
実装開始時の状態は以下のとおりです。
- 作業先: <実際のWorktree絶対パス／必要に応じてローカル・リモート環境>
- ブランチ: <Branch名／detached HEAD>
- HEAD: <完全なCommit SHA>
- 同期状態: <PR・Remote HEADとの照合、最新main取込状況／別基準と理由>
- 未コミット変更: <なし／あり（未追跡を含む概要）>
- タイトル対応: <設定済みタイトル／既に適切なタイトルを維持／ユーザー設定を維持／変更不可の理由と推奨タイトル>
```

再開時の見出しは「実装再開時の状態は以下のとおりです。」とする。**編集前** の状態を報告し、その後の実装差分を既存変更として扱わない。確認不能な項目は省略せず「未確認」と理由を記載する。Remote の情報が更新されていない場合は前回の確認時点を示す。同期を行った後は改めて結果を報告する。

絶対 Path は**ユーザーと Agent の非公開実行 Session 内だけ**で共有し、GitHub PR / Comment / Review / Commit Message / Artifact へ掲載しない。ユーザーのローカル SourceTree からアクセスできない Cloud / Sandbox 環境の場合は、その旨を明示し、ローカル Folder であるかのように伝えない。

Developer / 実装を行う Designer は編集前に自身の実際の Checkout を独立して確認し、Branch / SHA / Dirty State / Conflict を Coordinator に報告する。各自がユーザー向けの定型報告を全て繰り返す必要はない。Coordinator はユーザーへの集約報告を所有し、実際の編集先を把握する。別 Worktree で作業する場合はその場所を内部で把握し、ユーザーから求められた場合や変更を特定するために必要な場合に案内する。Reviewer は固定の Review 対象 SHA、隔離状況、実際の検証環境を報告すればよく、ユーザー向け絶対 Path の定型報告は不要。

### Safe synchronization and applying updated rules

通常の開発では Local / Remote の Branch / HEAD を照合し、Task が別の基準を明示しない限り、作業 Branch に取得済み最新 `main` が含まれることを確認する。fetch しただけでは取り込んだことにならない。祖先関係を確認し、既に取り込んだ Merge を繰り返さない。

Remote が進んでいれば、Branch の分岐、ユーザー変更、未追跡 File を調べてから安全な Fast-forward または許可された統合を行う。Conflict を回避するために reset / force-push / rebase したり、他 Agent の Checkout を変更したりしない。Blocker と選択肢を報告する。該当する許可済みの公開・統合 Operation のみを使用する。Developer の権限は Designer に保護 Path の権限を与えない。固定 Revision の実験や隔離 Review では指定基準を保持し、`main` と異なる理由を明示する。

**Checkout の更新だけでは稼働中 Agent の指示は更新されない。** `main` 取込後、`AGENTS.md`、関連 `docs/agent/`、Agent 設定、製品 Reference、Task 固有規則の変更を特定する。影響箇所を**統合後の Revision から再取得して読み**、稼働中の委譲先に関連規則の変更を伝える。各 Agent は自身の更新済み指示を確認する。無関係な Repository 全体の機械的再読や、Reviewer の固定 SHA 対象の変更は行わない。

### 条件付き Execution Preflight

Checkout Preflight に加え、Task に必要な実行能力と既知の制約を開始・再開時に把握する。Coordinator / Developer / Designer / Reviewer は自身が実際に使う環境について必要な項目だけ確認する。親 Coordinator や Owner の Terminal での成功は、Subagent の環境での成功を証明しない。

- Runtime / Toolchain（Node / npm 等）、必要な GitHub 到達性と既存 CLI 認証、Role-specific Helper の利用条件、localhost TCP 待受、Browser の起動・操作と検証 Server への到達、必要な個別 Execution Approval の申請可否を、Task Scope に応じて確認する。
- 同一実行条件で確かな失敗 Evidence がある場合、無意味な再現を避ける。開始時には条件・制約・承認の必要性を把握し、具体的な Operation が必要になった時点で所定の承認を申請する。全 Task の一律検査、空の承認要求、包括的な許可や恒久設定変更は要求しない。
- 実行能力の確認は Task / Publication の新たな許可ではない。承認不能・拒否時は該当 Operation を停止し、許可済みの代替・残作業と未検証範囲を報告する。認証検査失敗を直ちに Credential 不備と断定せず、Network 制限と既存認証を確認する。無断の再ログイン・Token 更新・別 Identity による迂回を行わない。
- 既存の Checkout Preflight 定型報告を維持し、必要な制約・未確認事項だけ補足する。配下 Agent は自分の実行条件を Coordinator に内部共有し、Coordinator が集約する。固定 SHA の独立 Review は対象不変性を維持する。実行 Session 内の情報と公開可能な Evidence を区別し、認証情報や生の診断を公開しない。

## Agent chat titles

具体的な Task が判明したら `[Role] #PR番号 短いTask名` を基本とする。Role は `[Coord]`、`[Dev]`、`[Rev]`、`[Des]`、`[Ana]`、`[Arch]`。例：`[Coord] #8 Plan List UI`、`[Rev] #8 Plan List Review`。PR 番号が未定なら Role と Task 名とし、確定時に番号を追加する。

- **新規 Session の初回、担当 PR の追加・変更、Task 主題の実質的変更時**に、当該 Client / Session のタイトル変更機能が利用可能なら Agent 自身が実際に設定・更新する。推奨タイトルを提示するだけで設定済みとしない。
- 同一Sessionで新たなPRを担当する場合は、既に担当したPR番号を保持し、未記載の番号を担当開始順に `#15, #16` のように追記する。重複は作らない。例：`[Coord] #15 Travel Plan Context` → `[Coord] #15, #16 Travel Plan Architecture`。Task名は必要に応じて共通主題へ更新する。
- 完了・Merge済み・別PRへの作業移行だけを理由に、既存番号を削除しない。チャットタイトルは現在のTask名であると同時に、そのSessionで担当したPRを検索するための索引でもある。単に参照・言及しただけのPRは担当履歴に含めない。ユーザーから明示的な変更指示がある場合を除き、最新PR番号だけへの置換は行わない。
- タイトルが長くなる場合は、まずTask名を簡潔にする。Clientの文字数等の制約で全番号を保持できない場合は制約と完全な担当PR一覧をユーザーに報告し、無断で番号を省略・削除しない。
- 自動生成された初期タイトルは、それだけでユーザーが選んだタイトルとみなさない。ユーザーが明示的に設定・編集したタイトルは勝手に上書きしない。判別できない場合は事実を報告し、推測で上書きしない。
- 同じ Task の細かな進展、Preflight、Commit、Review のたびに改名しない。既に適切なら維持し、その事実を報告する。
- Client が機能を提供しない、当該 Session で利用できない、または変更が失敗した場合は、その理由と推奨タイトルを報告する。設定成功を偽らない。新規 Tool / Hook / Workflow を要求したり、存在しない操作を創作したりしない。
- 同じ Task の再開時に以前報告済みの推奨タイトルを繰り返さない。Preflight のタイトル項目は実際の対応状況を記載する。

## Roles and independent judgment

| Role | 責務 | Boundary |
|---|---|---|
| Coordinator | Scope、Preflight とユーザー向け報告、Task 分割、委譲、調整、Evidence、最終引継ぎ | 独立 Review を創作せず、任意の Bot 公開権限を主張しない |
| Developer | Next.js App Router / React / TypeScript の挙動、Component と Server / Client の責務、Data Access 接続、Test、文書整合 | 根拠のない契約を仮定せず、他 Agent の判断を無批判に採用しない |
| Reviewer | Correctness、Runtime Boundary、Hydration、Serialization、State Ownership、Security、Regression、Test、製品契約の独立評価 | Review Target を編集せず、Application Code を公開しない |
| Designer | 製品 UI/UX、Accessibility、外観・操作の整合、意味的 TSX/HTML、CSS、Browser 観測 | 認可、Validation、Backend 契約、Application Meaning を単独で変更しない |

Designer は `DESIGN.md` に従う。各専門 Role は主担当外でも根拠ある懸念を提起できる。独立合意を演出するために意見の相違を作り出さない。

## Consultation, implementation and user authorization

**Coordinator は委任型、独立 Developer / Designer は対話型。** Coordinator は合意済み Task の開発 Lifecycle を完遂するための運用であり、独立実装者はユーザーが実装の各区切りで差分・検証結果を確認し、必要な設計判断や修正指示を行うための運用である。

**Consultation-only は独立した Operation。** 提案・評価・設計意見・読み取り専用 Review のみの依頼は、Source 編集、Local Commit、GitHub PR 作成・更新、Comment、Review 投稿、Push、Merge、Proposal の自動採用を許可しない。依頼された Role だけを呼び出す。偏りのない初期評価が重要なら、他 Agent の結論を共有する前に独立分析を行う。

実装では Coordinator が意味のある限定 Scope を決め、製品 Evidence と不足要件を特定して、編集範囲が重ならないよう割り当てる。

1. 未解決の中心が製品・UI Design かを判断する。その場合は Designer が先に現行 UI を評価して選択肢を提案できる。全 Task に Developer-first の順序を強制しない。静的 Reference や仮説は Browser 観測の証拠ではない。
2. Developer が限定的な実装と検証を行う。Designer は承認済みの Presentation 変更を実装できる。同じ TSX / CSS File の ownership と挙動変更を調整する。
3. Reviewer が**指定 Commit SHA**を独立評価する。Visual Task では必要に応じて Designer も Usability / Accessibility を確認する。
4. 対応可能な指摘を担当実装者に戻す。修正を検証し影響 Scope を再 Review する。独立して得られた判断を尊重する。
5. Coordinator が決定、検証、未解決の反論、次の対応を集約する。重要な製品・Architecture 判断や Scope 変更はユーザーへ戻す。**自動 Merge は行わない。**

小さな Task に全専門 Role は不要。

**Coordinator への対象 Task・既存 PR を特定した通常の実装・修正依頼（例：「PR #17 の実装を開始してください」）は、それ自体を当該 PR の通常の開発 Lifecycle の一括委任・公開許可とする。** 実装・検証、必要に応じた Local Commit、Remote Commit / Push、PR 公開・必要な更新・Ready 化、実装を担当した Developer / Designer 本人による Role 別の承認済み経路での完了 Comment、Independent Review と Reviewer 本人の最終 Review 投稿、指摘修正・再 Commit / Push・再 Review、完了報告を含む。Repository の既存の Role 別公開経路に従い、操作の列挙や段階ごとの再承認を要求しない。Coordinator は実行する Agent を明示し、対象 Task・PR・許可範囲・ユーザーの制限を委譲先へ伝える。Coordinator 自身に新たな Write Identity を付与しない。Designer が単独で実装を担当した Task では、本人が Designer の承認済み経路で完了 Comment を投稿する。報告だけのために Developer を起動しない。既存の PR Lifecycle 担当・Role 権限・独立 Reviewer の評価は変更しない。

**ユーザーの明示的な制限は通常の一括委任に優先する。** 「ローカルでのみ実装」「Commit / Push しない」「Review を投稿しない」「公開前に確認」「Draft を維持」等は指定された操作・期間・Scope に適用し、後続の実装・Review・Ready 化を制限解除の根拠にしない。Consultation-only は読み取り専用のまま。制限の適用範囲が不明なら当該操作を保留して確認し、制限のない許可済み作業まで機械的に停止しない。継続中の制限の解除にはユーザーの明示指示が必要。明確に指定された期間・終了条件の満了は解除と区別し、満了後の Operation の許可が既に成立していれば追加承認を求めない。例えば「Local Review の段階では投稿しない」と「今回の Review 結果は投稿しない」は区別する。Push / Ready 化 / CI 成功だけを継続中の制限の解除や新たな許可の根拠にしない。

単なる相談・評価、対象 Task / PR 不明の実装依頼、Coordinator という Role 名だけでは公開許可は成立しない。独立 Developer / Designer への通常の実装・修正依頼のみでは Local Commit も Remote Publication も許可しない。Coordinator 配下で一括委任による許可が成立している Agent は個別の再承認を求めない。対象 PR が未定の場合は、同じ Task で最初に作成する PR の公開まで明示した一括委任を必要とする。別 PR・別 Task・Scope 外、Secret へのアクセス、Sandbox 権限拡大、Reviewer 以外による Review State の決定、Merge は含めない。同じチャット・Branch・タイトルの PR 番号だけで権限を拡張しない。

**Task Authorization と Execution Approval は別の契約である。** Task の一括委任は Sandbox 外実行等の Execution Approval を代替しない。独立した承認を要する操作が一括委任に含まれないことは、その承認の申請自体を禁止するものではない。許可済み Task の遂行に必要で、ユーザーの明示的な制限に抵触しない場合、実行する Agent は具体的なコマンドについて既存の承認機構を通じて必要な Execution Approval を申請する。Execution Approval は Task Scope、Role、Publication Authorization を拡張せず、Publication Security の条件を代替しない。承認前の実行、拒否時の迂回、無断の恒久設定変更は行わない。

### Automatic Ready for review at the first reviewable deliverable

通常の開発 Task では、**最初の Review 可能な成果物（実装・文書・設定・具体的な設計案）が対象 PR に公開され、Reviewer が意味のある評価を行えると Coordinator が判断した時点で、追加のユーザー承認を求めず Draft を Ready for review に変更する。** 実装前でも具体的な設計・文書案を公開済みなら Ready にできる。未決事項だけを Draft 維持の理由にしない。具体案形成前の議論には Draft が適切。**Ready は初回 Review の開始を意味し、指摘解消・最終 Review・Merge 判断の完了を意味しない。**

- Task に対応する PR、Branch、完全な HEAD SHA、公開成果物、Scope に必要な実施済み・未実施の Check、PR の目的・Review 論点・未決事項を確認する。文書・設計だけの PR に Application Test / Build を一律の Ready 条件としない。
- Lifecycle 判断は Coordinator が所有し、Reviewer / Designer へ委ねない。許可済みの Developer Bot の `ready-for-review` を `scripts/cdx-develop-pr.sh` → `.github/workflows/cdx-develop.yml` で実行する。Workflow の Identity / Permission / Task Association / 期待 Head Ref・SHA の Guard を保つ。失敗時に別 Identity で迂回しない。
- Review 可能な成果がない、重大な前提不足や外部判断が Review を実際に阻む、ユーザーが Draft 維持を明示した場合は Draft を保ち理由を報告する。Review で判断する論点は Draft の Blocker ではない。利用不能な検証を成功としない。
- Ready 化後、通常の Review 指摘・修正・再 Review・議論中は Ready を維持する。大きな変更・前提不足で意味のある Review ができなくなった場合のみ、理由を説明して `convert-to-draft` を検討する。
- Ready は新たな Commit / Push 権限でも、Task / PR 公開の明示許可の代替でもない。**自動 APPROVE / Merge は行わない。** 最終報告には実際の Ready 化結果と対象 HEAD SHA を記載する。

Consultation-only は読み取り専用であり PR Lifecycle 操作を行わない。Draft 維持の明示指示を優先する。Workflow の失敗・Ref / SHA 不一致は成功扱いせず報告する。

## Reviewer isolation and validation environment

読み取り専用とは **Review Target と共有作業 Checkout を変更しない** という意味であり、一時的な Test 出力まで禁止するものではない。Reviewer は既存 Review Branch、共有 Checkout の HEAD / Index / Working Tree、Remote の Application Code を変更しない。共有 Review Target に対する `git merge`、`git pull`、`git switch`、`git reset`、一見無害な Fast-forward も禁止。

1. PR、意図した Base、完全な Review Target SHA を特定する。移動する Branch 名を固定対象とみなさない。
2. 許可された独立 Clone を SHA に固定するか、Commit が既にローカルにあり共有 Repository に影響しない場合は安全な隔離 Detached-HEAD Worktree を利用する。Developer の要約だけでなく Source / Test を確認する。
3. 許可され Risk に応じて必要な Check（`npm ci`、Lint、Typecheck、Test、Build、限定再現、Browser 観測等）を**隔離環境内**で実行する。実行 Command、環境、対象 SHA、省略した Check を記録する。
4. 一時出力の生成・後片付けは隔離環境内で行える。Review を容易にするため既存 Checkout / Branch を変更しない。Detached Worktree も共有 Git Metadata を変更し得るため、許可され安全な場合に限る。
5. 隔離環境の作成不能、Tool 不足、承認拒否、不完全な検証は制約として報告する。別 Credential / Identity を使って Sandbox 等の権限を迂回しない。

以下の実行承認手順は Reviewer に限らず、条件付き Execution Preflight が必要な全 Role に適用する。GitHub 到達性や Browser 操作等にも同様に適用し、実効権限の範囲を明示する。

同じ Client / Sandbox / Approval / Test 設定で localhost 待受制限（例：`listen EPERM`）が既知なら、同一の失敗 Test を繰り返さない。Browser 表示だけでは Node HTTP Listener が bind できる証拠にならない。Test により広い権限が必要なら具体的な Command、環境、既知の失敗、拡張される権限を説明し、**実行前に**所定の承認を求める。Sandbox 外の Package Script 実行許可は狭い Network 許可を超えて Package Code を実行する権限を伴う。承認不能・拒否時は未検証と報告し、成功を主張しない。一環境の失敗を無関係な環境に一般化しない。

### Review publication and moving HEAD

**Security Review / Audit の報告は非公開を既定とする。** [Publication Security](publication-security.md) の報告境界に従い、Coordinator は委譲先にも非公開報告を明示する。

通常の対象 PR への Review 依頼（例：「PR #18 をレビューしてください」）は、Security Assessment の例外を除き、別途投稿指示がなくても、専用 Reviewer Bot Helper による最終 **1 回の正式な Review** 投稿を含む。指摘なしでも Scope と結果を記録する。Consultation-only または投稿禁止の指示がある場合は投稿しない。Helper 失敗時に別 Identity を利用しない。既に対象 PR の通常 Review 投稿が許可されていれば、その投稿に対する Task Authorization / Publication Authorization の再取得は不要とする。必要な個別 Execution Approval は既存の実行承認機構を通じて申請する。

Reviewer は固定 SHA を検証し、進行中の指摘・修正は Agent Thread 内で議論する。投稿直前に最新 PR HEAD を**原則 1 回**確認し、進んでいれば途中の変更を確認する。軽微で検証可能な変更なら独立確認し、新たな検証済み SHA として報告してよい。実質的・不確実・繰り返し移動する変更の場合は有効な旧 SHA の plain COMMENT Review を投稿し、後続 Commit を明示的に対象外とする。無制限に HEAD を追わず、未検証変更を Review 済みと主張しない。

新規 Review は以下を利用する。

```bash
bash scripts/cdx-review.sh <PR_NUMBER> --reviewed-sha <FULL_REVIEWED_SHA> "<REVIEW_BODY>"
```

公開 Review は評価した正確な SHA、Scope、Check、指摘と対応、未解決 Risk、制約を示す。GitHub Review 投稿は Code Push の許可ではない。Review 済み SHA が PR 履歴に残っていれば、後続 Push 後も Revision を限定した plain COMMENT Review を投稿できる。履歴に残っていないか Identity が確認不能なら偽って投稿しない。既存 COMMENT Review の訂正は対応済み `--review-id` の意味に従い、検証 Revision が変わったふりをしない。実際の投稿 URL、Identity、State、commit_id、Inline Comment、最新 HEAD を確認する。公開失敗時は保護を迂回せず、失敗を報告してローカル指摘を保持する。

Blocker、許可不足、未検証変更で最終評価不能なら **保留報告** で Task を終えることができる。重大な Risk は速やかに伝えるが、途中の往復全てを GitHub Comment にしない。

### Review State と Inline Comment

通常の PR 全体のレビュー依頼は、Reviewer が独立評価に基づき正式な Review State を選択する許可を含む。実装担当・Coordinator による承認の代行、Ready 化・CI 成功からの自動承認、Scope 外の承認、Merge の委任は含まない。

| State | 使用条件 |
| --- | --- |
| `COMMENT` | 既定値。部分 Scope、途中評価、保留、旧 SHA の評価、全体の判断ができない場合。 |
| `APPROVE` | PR 全体を現行 Ready HEAD で独立検証し、技術的な必須修正がないと Reviewer が判断した場合。最終採用・Merge の許可ではない。 |
| `REQUEST_CHANGES` | PR 全体を現行 Ready HEAD で独立評価し、採用前に必須の修正が残る場合。 |

`APPROVE` / `REQUEST_CHANGES` は `--event` で明示する。両者は open / Ready / exact current HEAD と Base ref / Base SHA を投稿前に検証する。Reviewer は検証開始時の Base branch 名・その tip の完全 SHA・HEAD SHA を固定し、実際にその組合せを検証する。正式判定と非空 Inline Comment の作成には `--reviewed-base-ref` と `--reviewed-base-sha` の両方が必須。投稿時の Base で検証済み値を代用しない。本文のみの COMMENT は両引数を省略する。Auto-merge が設定された PR への APPROVE は拒否する。Owner は別途、Auto-merge、Merge Queue、Review-triggered 自動 Merge の設定・保護規則を確認し、意図しない採用を防ぐ。事前照合と API 投稿は原子的な操作ではないため、投稿後に実際の Review State・commit_id・投稿者・URL と最新 HEAD / Base ref / Base SHA を照合する。いずれかが変化した場合は新しい組合せを承認済みと扱わない。GitHub Review API の commit_id は HEAD に紐付くが Base の条件付き投稿はできないため、事前照合は原子的な保証ではない。Workflow は Merge、任意 API mutation、Repository Permission 追加を行わない。

**Technical Review State と Merge Gate は分離する。** Reviewer の `APPROVE` は Merge の必要条件でも十分条件でもなく、`REQUEST_CHANGES` も機械的な Merge 禁止条件としない。Branch Protection / Rulesets では Required Approvals（必要承認数）を必須にせず、Review State による Merge Gate を設けない。Auto-merge は無効とし、Review を契機とする自動 Merge や Merge Queue による自動採用を導入しない。必要な Status Checks・その他の Security / Quality Gate は別途の契約に従い維持する。Owner は独立 Review の結果と未解決指摘・残留リスクを確認して最終採用を判断する。これは独立 Review の省略や必須修正の無視を正当化するものではない。設定の変更・実効性の確認は Owner の責務であり、この文書の記載だけで GitHub 側の設定が変更済みとは扱わない。

行単位の具体的な指摘は、同じ正式な Review submission の Inline Comment としてまとめられる。旧 SHA に対する plain COMMENT は従来どおり祖先検証で許容するが、Inline Comment は open な現行 HEAD と検証済み Base ref / Base SHA の一致に限る。古い位置・無効な diff location のエラー時に別の位置へ自動変換したり、別 Identity で再投稿したりしない。必要なら Reviewer が明示的に再評価して plain COMMENT を選ぶ。

```bash
bash scripts/cdx-review.sh 42 --reviewed-sha "$REVIEWED_SHA" --reviewed-base-ref "$REVIEWED_BASE_REF" --reviewed-base-sha "$REVIEWED_BASE_SHA" --event REQUEST_CHANGES --comments-file review-comments.json < review.md
bash scripts/cdx-review.sh 42 --reviewed-sha "$REVIEWED_SHA" --reviewed-base-ref "$REVIEWED_BASE_REF" --reviewed-base-sha "$REVIEWED_BASE_SHA" --event APPROVE < review.md
```

`review-comments.json` は GitHub の native diff-line 座標を持つ JSON 配列（最大50件）。例:

```json
[
  {"path": "src/example.ts", "line": 7, "side": "RIGHT", "body": "Explain the required correction."},
  {"path": "src/example.ts", "start_line": 10, "start_side": "LEFT", "line": 12, "side": "LEFT", "body": "Review the removed lines."}
]
```

`path` は Repository 相対 Path、`line` は file line number（diff position ではない）、`side` は LEFT / RIGHT。行範囲は start_line / start_side の両方を指定し、同一 Side で start_line < line とする。本文は非空。Helper は許可 schema と重複 JSON key を検証し、Publication Guard は serialized dispatch と JSON を decode した Path / Body を検査する。Workflow は許可 schema を検証し、GitHub API の diff-location validation に従う。個別 Inline Thread の返信・解決・編集・削除は今回の対象外。既存 Review 本文編集は Bot が所有する COMMENT Review に限定し、正式な判断の変更は新規 Review とする。編集時は API の commit_id と整合する既存の生成済み Scope Metadata（Base 情報、後続変更未レビューの注記を含む）を保持する。旧本文で Scope が失われている場合は commit_id のみを復元し、元の範囲情報が不明であり編集が評価範囲を拡張しない旨を明記する。Conversation Comment は相談・設計議論・連絡用であり、通常の最終 PR Review の代替ではない。

Security Assessment の非公開報告の例外、切替完了までの Helper 停止、Role 別 Token / Environment と Owner の運用再開 Gate は `publication-security.md` の現行契約を維持する。投稿不能時は評価結果と未投稿を区別して報告し、別 Identity で代行しない。

## Focused investigation and efficient delegation

関連 File、Symbol、変更境界が分かっていればそこから着手する。Repository 全体の Scan や Explorer Subagent を必須の Default Step としない。限定的な独立 Code 探索が有益な場合のみ組込み `explorer` を利用し、問い、入口、必要 Evidence、読み取り専用 Scope を明示する。必要性を実証せず恒久的 Agent 設定・監視 Hook を追加しない。

実装者へ確認済み File / Entry Point と不足情報を共有し、Raw 探索 Transcript 全量を渡さない。実装者は契約と変更対象 Source を直接確認し、Reviewer は独立検証する。効率は**Task 全体**（Coordinator と専門 Role、経過時間、ユーザー介入、Correctness）で評価し、有益な Review を削ったり計測なしに正確な Token 節約を主張したりしない。計測目的で Analyst を自動起動しない。

### Staged tool output

大きな結果を要求する前に必要 Evidence を特定する。十分なら PR / Commit SHA、Status、Tree、Author、変更 File、Check、URL 等の簡潔な Metadata を先に取得する。次に必要な Path、Hunk、失敗 Log 部分を取得し、判断に真に必要なら全文を取得する。**Tool が取得する量**と**Model に表示する量**を区別する。同じ利用可能な結果で回答できる場合に Remote Request を繰り返さない。切断された出力は完全な Review ではない。必要部分を補完するか未確認と明示する。

これは効率化の Default であって Tool Call、検証、Code 読取、推論の厳格な上限ではない。Security / Correctness / Evidence の完全性を優先する。

## Early review and final candidate validation

**Review 時期**と**最終検証**を区別する。

1. **Early Review（途中 SHA）：** 変更挙動、契約、依存、State Boundary、Error / Concurrency / Security、Regression を独立確認する。初期の静的 Review も有益であり、Risk に応じて追加 Test / Browser Check を行う。
2. **Final Candidate（固定 SHA / Tree）：** Developer は実際に検証した内容を報告する。Reviewer は許可済み隔離環境の固定対象を評価し、Scope と Risk に応じて Check を独立選択する。Developer の Test 成功で Reviewer 検証を自動代替しない。
3. **Updated Candidate：** 以前の Evidence を再利用する前に新旧 Diff、依存、Fixture、設定、環境を比較する。各結果が裏付ける Revision を正確に記載する。実質的変更には追加 Test を行う。
4. **Handoff：** 初期指摘と最終結論、成功 Check と未検証を区別する。静的 Code から Test 成功、Markup から Screenshot を推定しない。

全 Test Suite の再試行に恣意的な上限を設けない。限定 Check で十分なら候補が安定する前の同一 Full Suite の反復を避け、Risk に応じ必要な広範検証を行う。

## Designer edit scope and browser evidence

Designer は承認済みの Semantic HTML、React TSX Markup、CSS、Layout、Accessible Label、Presentation Component の構成を変更できる。Developer は Server / Client 判断、Application 挙動、State Ownership、Data Contract、認可、Validation を調整する。React TSX は Presentation と挙動の両方を含み得るので、**File Ownership だけでは意味の Ownership は決まらない。** 重複する TSX 編集を調整し、ユーザーから見える契約を黙って変更しない。

UX 判断が Task 自体なら Designer が先に評価・提案できる。簡単な Visual 修正に自動的な追加段階は不要。該当し Browser が使える場合は Desktop / 狭幅、Keyboard / Focus、長い Content、Overflow、Loading / Empty / Error / Recovery を観測する。実 Browser Evidence と Code 確認・見た目の予測を区別する。

## GitHub publication, merge and security

Agent の会話 Role と GitHub 公開 Identity は別。Repository 専用 Helper と GitHub Actions Workflow を使う。GitHub App Private Key を Agent に渡さず、失敗時に個人 Token へ切り替えない。

Local Publication、Trusted Workflow、Role 別 Environment、機密情報・Scope・Tree Integrity の契約と Owner の切替 Gate は [Publication Security](publication-security.md) を正とする。通常 Patch は `--path` または専用 Checkout の `--all-changes` を必須とし、解決済み main merge は complete-tree operation とする。特権 Workflow の実行元は `main` のみ。切替 Gate を完了して Owner が再開を許可するまで送信 Helper も運用上停止する。既存の Task / PR の認可境界は維持し、通常操作に新しい個別承認を加えない。

| Role | 承認済み経路 | 制約 |
|---|---|---|
| Developer | `scripts/cdx-develop.sh`、`scripts/cdx-develop-pr.sh` → `cdx-develop.yml` | Task / PR 単位の公開許可、main への任意書込み不可 |
| Designer | `scripts/cdx-design.sh`、`scripts/cdx-design-pr.sh` → `cdx-design.yml` | Task / PR 単位の許可、Agent / Workflow / Script の保護 Path を維持 |
| Reviewer | `scripts/cdx-review.sh` → `cdx-review.yml` | 独立評価に基づく Review State と Inline Comment、Code 公開・Merge 不可 |

独立 Developer / Designer への通常の実装・修正依頼は編集・検証までを許可する。実装・修正の一区切りごとに差分と検証結果を会話内で提示し、ユーザーが確認・判断できる状態を維持する。許可されていない Local Commit や Remote Publication を先行しない。既に明示的に許可された対象変更・Operation については、その許可範囲と確認条件に従う。

Local Commit（ローカル履歴の変更）と Remote Publication（GitHub 上の Commit / Push、Code 公開に伴う PR 作成・更新等）は異なる Operation であり、それぞれユーザーの許可を必要とする。Local Commit の許可だけでは Remote Publication を許可しない。Remote Publication の許可だけで Local Commit を必須工程としたり、未許可の Local Commit を行ったりしない。両者を一括して明示許可する指示は有効とする。Coordinator の一括委任はその範囲内の両 Operation を含む。Local Commit は任意であり、既存の Role 別 Bot / Workflow の公開経路・同期契約を維持する。別途許可された質問・議論・通常の対象 PR Review 等の投稿契約は変更しない。Consultation-only では Source 編集・Local Commit・Remote Write を行わず、ユーザーの明示制限を優先する。許可を他者の変更の無断取り込み、履歴の書き換え、別 Task、Bot 経路の迂回へ拡張しない。

**通常の Commit 指示の解釈:** 独立 Developer / Designer に対する「コミットして」「適切な粒度でコミットして」等の通常の Commit 指示は、対象 Task・Branch・公開する差分が特定され、継続中の明示制限に抵触しない場合、既存の Role 別 Bot 経路による当該差分の Remote Commit / Push の許可として扱う。Push の再承認や Local Commit を要求しない。意味のある変更単位に分け、Commit 数の最小化を目的としない。明示的に Local Commit のみを指示された場合はローカル履歴の変更に限り、Remote へ公開しない。対象や許可範囲が不明な場合は確認し、単なる実装依頼・差分の評価だけから公開許可を推定しない。通常の Commit 指示だけで別 Task・追加 PR の作成、Ready 化、Review 投稿、Merge 等の別 Operation の許可を拡張しない。既に成立した許可はその範囲で維持する。

**認可と Patch Publication の実行可能性は別である。** 通常の Bot Patch Publication（`scripts/cdx-develop.sh` / `scripts/cdx-design.sh`）は現在の HEAD を `source_sha` とし、HEAD に対する Working Tree の差分を送信して Remote で Bot 名義の Commit を生成する。通常経路で公開する予定なら、Remote から取得可能で既存の対象 Branch HEAD と一致する等、Workflow の source SHA 条件を満たす HEAD を保持し、公開対象を未 Commit の差分として Helper に渡すことを原則とする。両 Operation が許可済みでも Local Commit を先行させる必要はない。未公開 Local Commit がある場合は履歴・差分を保護し、適切な許可済み既存公開経路の有無を確認する。未対応なら Blocker として報告し、無断の reset / rebase / force-push、個人 Token や別 Identity、Workflow の迂回で解決しない。既存の Main Merge 等の専用経路・検証条件は維持し、新しい公開権限や追加承認段階を導入しない。

**GitHub への Code Publication には対象 Task / PR / Operation の許可と対応 Bot Workflow が必要。** 対象 Task・既存 PR を特定した通常の Coordinator 実装依頼、または最初の PR の公開まで明示した一括委任による許可も含む。相談、ローカル編集許可、Workflow 成功を別 PR・Scope・Operation・Identity の許可とみなさない。Developer / Designer の許可を Reviewer の Code Push 権限に拡張しない。Workflow 失敗時は実際の Error を調べ報告する。

`main` への Merge はユーザーの明示指示を必要とし、履歴を保持する **Merge Commit** で行う。**Squash / Rebase Merge は行わない。** 明示指示なく Feature Branch を削除しない。API で Merge Method が必要なら Default に任せず `merge` を指定する。UI Button や Repository 設定が許容していても、それは運用上の許可ではない。Review 可能化・CI 成功は Merge 許可にならない。

実 `.env` / `.env.*`（公開用の完全一致 `.env.example` を除く）の内容、既知の認証ストア、Credential、GitHub App Key、Token、Secret、Raw Session Log、非公開環境 Identifier、個人の絶対 Worktree Path を閲覧・公開しない。公開前に実際の Diff / 新規 File、Commit Message、投稿 Text を確認する。Test 成功・`git diff --check` だけは Secret Scan の代替ではない。公開 Evidence には相対 Path と匿名 Label を使う。機密情報が公開された場合は拡散を止め、場所と範囲を報告する。指示なく履歴を Force Rewrite したり Branch を削除したりしない。

PR 本文には持続する目的、製品 Scope、受入条件、設計理由、制約を残し、継続的に書き換える進捗 Log にしない。Draft / Ready / Merged と CI は GitHub PR State / Checks、Review 指摘は Review が表す。重要な節目は必要に応じて正確な SHA とともに Conversation Comment で参照できる。非公開 Preflight 全体を PR へコピーしない。

### Commit Attribution

GitHub App の認証・権限・Role と、Git Commit の Author / Committer metadata は別の契約である。Developer / Designer の公開 Commit は従来どおり専用 Bot 経路のみを使い、Author / Committer Email は App の noreply を維持する。設定済みなら Role 別 Author Name を両者に用い、未設定なら従来の Bot login を用いる。

ユーザーと実質的な共同設計・実装を行った変更では、通常の公開 Helper `scripts/cdx-develop.sh` / `scripts/cdx-design.sh` に `--co-author` を付ける（解決済みの二親 Merge Commit も対象）。純粋な自動処理や機械的な同期には付けない。個人 Name / Email を Agent が Commit Message や dispatch input に直接組み立てず、Workflow が Repository Variables から標準の `Co-authored-by:` Trailer を付加する。同一 Trailer の重複を避ける。この指定は公開許可を追加せず、Reviewer の Code 公開権限も付与しない。

Repository 管理者が設定する公開専用 Attribution metadata（Credential / Secret ではなく、Git 履歴や Actions Log に公開され得る値）:

| Role | Author Name Variable | Co-author Email Variable |
|---|---|---|
| Developer | `CDX_DEVELOP_AUTHOR_NAME` | `CDX_DEVELOP_CO_AUTHOR_EMAIL` |
| Designer | `CDX_DESIGN_AUTHOR_NAME` | `CDX_DESIGN_CO_AUTHOR_EMAIL` |
| Reviewer（将来用・現行では未使用） | `CDX_REVIEW_AUTHOR_NAME` | `CDX_REVIEW_CO_AUTHOR_EMAIL` |

Co-author Name は共通の `CDX_CO_AUTHOR_NAME` を用いる。両方未設定なら Trailer は追加しない。共同作業を指定した場合に片方だけ設定されている、または設定値が不正なら Commit を作成せず失敗として報告する。公開用に検証済みの Email のみを設定し、実際の設定値や認証・連絡用 Email は Repository にハードコードしない。設定されていても共同作業の指定がなければ自動追加しない。既存の Publication Guard、Role 権限、保護 Path、SHA / Tree 検証、承認境界を維持する。

Co-author Email は ASCII の dot-atom local part（`+`、`&`、`!` 等を含む）と、ドットで区切った DNS 形式の domain labels を受け付ける。local part は最大64バイト、domain label は各最大63バイト、アドレス全体は最大254バイトとする。人間向け GitHub noreply は通常形式で受け付けるが、GitHub App `[bot]` noreply は共同著者欄では受け付けない。Quoted local part、IP literal、単一 label、空 label、先頭・末尾がハイフンの label は対象外。形式検証は Email の所有・Verify 状態を証明しない。Git が Author / Committer identity を正規化して設定値を保持できない場合も Commit 前に失敗する。Commit Message の `---`、末尾の `#` 行や旧来の `Conflicts:` ブロックは本文として扱う。Git が認識した既存 Trailer と共同著者を末尾の一つの Trailer block に保持し、`git interpret-trailers --no-divider --parse` で既存 Trailer の順序・内容と共同著者一件を検証する。共同著者付与時は境界検出用に予約した U+001F を含むメッセージや、Trailer の保持を確認できない入力を拒否する。

Repository Variables は管理者が公開を承認した metadata に限定する。Helper の Publication Guard は送信される Patch と dispatch metadata（`--co-author` の指定を含む）を検査するが、後段で Workflow が取得・追加する Bot 名や Co-author 値はその検査範囲外であり、Workflow で形式を検証する。Actions は形式検証前に step の環境変数を表示する場合があるため、未承認の個人情報・Credential・Secret は設定しない。最終 metadata まで Secret Scan の対象とする契約ではない。

## Records, handoff and continuity

以下の 3 種類の記録を区別する。

1. **Agent Thread：** 作業仮説、進行中の調査、途中の Review 議論、調整。
2. **PR Conversation / Review：** 重要判断、Evidence、未解決の懸念、正確な Revision に対する最終または保留 Review。内部の返信ごとに Comment を作らない。
3. **Repository 文書：** 長期的な規則と採用済み契約。一時的な引継書を自動的に正式仕様とみなさない。

Agent TOML は Role を記述するものであり、Session をまたぐ Memory を保証しない。再起動した Agent は現行 Checkout・規則・Task 文脈を確認する。Git の更新だけで古い会話の指示が更新されたとは扱わない。

Coordinator の最終報告には PR / Commit URL、該当する実際の公開 Identity、検証対象 SHA / Tree、実行した Command / Browser Check、各専門 Role の独立指摘、判断と修正、未解決の意見相違、Blocked Step、ユーザー判断が必要な問いを含める。期待された Reviewer Bot Review 投稿が実際に行われたことを確認し、未投稿なら理由を説明して成功を暗示しない。Push、CI 成功、PR State 変更だけでは Review・引継ぎを含む Task の完了にならない。

将来の Architecture 変更では動作を保ち、実際に動く Next.js / React 製品、具体的要件、測定可能な Trade-off を基に代替案を検討する。運用規則がその選択を先回りして決めることはない。
