# Publication Security

## 責務と適用範囲

Role 別 Bot Helper による GitHub Publication の機密情報保護、送信対象の固定、特権実行の境界を定義する。Application Architecture、Task / PR の操作許可、Commit Attribution の契約は変更しない。既存の Coordinator 委譲の範囲内では通常操作への Task Authorization の再取得は不要。独立 Agent の既存許可条件は維持する。必要な Execution Approval は独立して申請し、Task Authorization・Role・Publication Security を代替または拡張しない。実行承認の契約は [Codex Orchestration](codex-orchestration.md) に従う。

以下は本変更が提供する実装契約であり、Repository 設定や実 Credential 移行が完了したという報告ではない。Private / GitHub Free の間は新しい特権 Workflow を実行不可とする。切替 Gate を完了して Owner が再開を許可するまで、特権送信 Helper も運用上停止する。Workflow の拒否条件は Helper による先行 Blob 作成や dispatch 自体を防ぐものではない。

## Local Publication

- 共有 Working Tree では `--path <repo-relative-path>` を必要なだけ指定する。Directory は subtree を含むため、他者の変更も含む場合は狭い File 単位で指定する。Rename は旧 Path と新 Path の両方を含める。同じ File 内の変更を自動分離しない。
- 専用 Task Working Tree で全変更が Task に属すると確認できる場合だけ `--all-changes` を使用する。両指定は排他的。通常の Patch Publication で省略不可。解決済み main merge は `--merge-main-sha` による既存の complete-tree operation とし、path 指定は不可。
- Sparse Checkout と skip-worktree entry を持つ Checkout は非対応とし、Scope や main merge の有無によらず Snapshot 作成前に拒否する。通常 Clone / Worktree / Linked Worktree を使用する。呼出環境の `GIT_INDEX_FILE` / `GIT_DIR` / `GIT_WORK_TREE` / `GIT_COMMON_DIR` による Checkout / Index 上書きは空値も含め拒否する。Worktree 本来の Index を特定・読取できない場合も停止し、候補用 Index はその確認後にのみ導入する。
- `snapshot-publication.py` は captured source SHA を基準として Temporary Git Index と専用の Temporary Object DB を作る。元の Object DB は Git alternate として読み取り、新規の候補 Object を元の DB に書き込まない。候補 Path（選択範囲の tracked entries と unignored untracked entries）を内容の staging 前に検査する。検査済みの File Path 集合を NUL 区切りで Index writer に渡し、Directory Scope を再展開しない。列挙後に追加された Path は次回以降の候補とする。Tree 生成後にも変更 Path が検査済み集合内であることを照合する。選択範囲にある未変更の tracked entry も Path 検査の対象となる。集合の固定は File 内容や File System の同時変更を原子的に固定するものではなく、後段の Frozen Tree 検査を維持する。Frozen Tree SHA と raw Patch の一致を検証し、検査済み bytes から gzip と SHA-256 を作る。通常公開・二親 main merge の双方で検査対象の Tree SHA を `expected_tree_sha` として送信する。実 Index は変更しない。正常終了・拒否時の一時領域は Helper が cleanup する。強制終了時の cleanup、既存 Object の削除、物理的な消去、同一 OS 権限からの隔離を保証するものではない。
- 全9送信 Helper は Guard の成功を要求する。Git origin が許可された Nu / Ne Repository の単一の canonical GitHub URL であることを確認し、Blob upload と dispatch の宛先を明示する。別 Repository を操作するときは、その Repository の許可済み Checkout を使用する。
- Comment / Review / PR Body の標準入力・本文 File は `read-publication-text.py` により UTF-8 の完全な本文を取得する。本文 File は Root の読取規則と共通の Path Policy を適用し、指定 Path と解決先 Path を内容読取前に確認する。`.env.example` のみ env 系の例外とし、既知の機密 Path と非通常 File を拒否する。共通 Path Policy は秘密鍵の代表的な名前・拡張子に加え、Git / AWS / netrc / PyPI / Docker / GitHub CLI / Google Cloud / Kubernetes の標準的な認証ストア名・Path を component 単位で拒否する。任意の独自認証ストアを識別する保証はなく、Root の機密 File 読取禁止は引き続き適用する。Symlink 解決は任意の同時 File System 変更や Hardlink 等に対する強制的な Access Control ではない。末尾改行を保持し、NUL、読取不能、サイズ超過を拒否する。不正 Ref 等の入力診断には生の入力値を再掲しない。
- 最終 dispatch の入力は JSON 標準入力で渡す。Patch の Inline / Blob route は維持し、Inline の最大55,000 Base64文字と全体60,000 UTF-8 bytesの安全上限を使用する。Blob を含む送信自体が GitHub write である。不要 Blob の削除・保存期間は保証しない。
- `gh auth status` の失敗は認証検査の失敗を示すが、Network 制限と認証不備を区別できない。Helper は生の認証診断を出さず、定型診断と従来の終了条件で停止する。別 Identity や無断の Credential 変更で迂回しない。Blob upload / dispatch 後の失敗は Remote 側の結果を確認し、操作が成立していないと確認できるまで機械的に再実行しない。
- Helper の成功は dispatch の受理であり、Operation 成功ではない。Run conclusion と対象 Remote HEAD / PR / Comment / Review の結果を確認する。失敗した場合は別 identity、直接 API、旧 Workflow で迂回しない。

例（許可済み Task のみ）:

```bash
bash scripts/cdx-develop.sh feature/example "feat: update example" \
  --path src/app/example.tsx
bash scripts/cdx-design.sh feature/design-example "style: update layout" \
  --path src/app/example.tsx
```

## Guard の検査と限界

`scripts/security/check-publication.py` は Gitleaks 8.30.1 を要求し、実行時に生成する無効な合成 PAT、旧形式および Stateless 形式の GitHub App Installation Token の検出と、正常入力の通過を自己診断する。Stateless Token は可変長として扱い、標準 Rule に加えて Publication 専用の Rule で検査する。明示 Policy を使用し、検出結果や Scanner の生 diagnostics を出力しない。Scanner 不在、異常終了、Version 不一致、検査不能は fail closed。raw Patch（削除行・context も含む）、変更 Path、対象 Blob、Commit / PR / Comment / Review Metadata を検査する。Inline Review Comment は送信前に schema と JSON key の一意性を検証し、serialized dispatch と decode 後の Path / Body を検査する。

具体的な Home Directory Path、一時作業領域の具体的な絶対 Path、英語・日本語の文脈付き Session UUID、実行履歴の構造化ファイル名も検査する。通常の Domain UUID、Commit SHA、匿名化ラベルを一律拒否しない。一時 Path の検出は命名・文脈に基づく heuristic とし、説明には原則として `<temporary-directory>` 等の匿名化ラベルを用いる。固定の説明用 Path だけを限定的に許容しても、Credential 検査や他の Privacy 検査を免除しない。誤検出時は文意を変えない安全な表現への変更を優先し、Scanner の検出規則を安易に緩和しない。Credential-bearing path、非通常 Git Object、サイズ上限超過等は停止する。検査の成功は全種類の機密情報が存在しないことの証明ではない。

Text / SVG は通常検査対象。Opaque Binary は原則停止する。必要な画像に限り Owner が内容・画素・Metadata・由来を非公開環境で確認し、`scripts/security/reviewed-binary-assets.json` に Repository 相対 Path と exact SHA-256 を登録できる。対象は app / src / public 配下の許容画像拡張子で、通常 File Mode のみ。旧 Blob も検査対象のため削除・Rename で承認が必要な場合がある。拡張子や Digest の一致は内容の安全性を証明しない。Agent は Policy を自分で緩めない。未知の Binary、False Positive、検査不能時は値を再掲せず Owner に報告する。

Guard は local defense in depth であり、同じ OS 権限を持つ主体が改変した Helper、Policy、Git 設定、実行ファイル、直接 API に対する強制的な隔離ではない。秘密値の参照や収集を行う権限を追加しない。History / PR / Actions Log の過去の露出は別途 Audit が必要。

## Trusted Workflow

特権 Job は許可された Repository ID / Owner ID、public visibility、保護済み main、正規 Workflow ref、Owner の actor ID / name、triggering actor、初回 Run、許可された operation を条件とする。Role 別 Environment は main のみ許容する設定を Owner が検証する。Feature Branch を実行元とする特権 dispatch は拒否。Feature Branch への公開は従来どおり。通常 PR CI は App Credential を使わない。

外部 Action は full commit SHA 固定。App Token は current Repository に限定し、Operation ごとの必要な Contents / Pull requests scope を要求する。Workflow / Issues write は要求しない。管理用 Helper の checkout は信頼済み workflow SHA を用いる。Patch は Event File から復元し、16 MiB 上限と SHA-256 を照合する。`git apply --index` により適用・staging を行い、適用後・Commit 前の Tree が `expected_tree_sha` と一致することを要求する。Commit 前の source SHA と Push 前の Commit Tree / Parent SHA（通常一親、main merge 二親）も照合する。Digest / Tree SHA は整合性検査であって Guard 実行の証明ではない。Reviewer の Identity 確認、Review / Comment 操作は Role の App slug を API 操作前に照合し、更新対象の所有者確認も別途維持する。正式 Review State と非空 Inline Comment は検証済み HEAD / Base ref / Base SHA の一致を API 投稿直前に照合する。 PR API の取得結果は Shell 変数に格納せず、gh CLI の stdout をバイト列のまま検証器へ渡す。strict UTF-8 decode 後に JSON を解析し、必要項目の存在・型を検証する。不正バイト列・欠落・異常値・API 取得失敗は拒否し、生の応答や診断を Log に出さない。draft は boolean、auto_merge は明示的な null または object を要求し、APPROVE は null の場合のみ許可する。本文編集では所有者・COMMENTED state・commit_id を再確認し、既存の生成済み Scope Metadata のみを保持する。照合と GitHub API 更新は原子的ではない。

Protected Infrastructure の変更を両 Role で制限する。対象は Workflow 内の実装を正とし、.github、.codex、Root AGENTS.md、docs/agent、CDX Helper / Security Policy / 関連 fixture・test を含む。Designer の scripts 全体の制限を維持する。Rename の両側、削除、取得失敗を検査し、明示 main merge のときだけ最新 main 由来で同一内容・mode・存在状態の継承を許容する。GitHub の Designer update-branch は既存の限定 operation として維持する。

Task Branch の remote head は準備時に照合し、通常の fast-forward push を使用する。対象 Branch の削除・作り直し・履歴書換えは Publication 中に行わない。準備時の照合は Push 時点の Branch lifecycle を原子的に保証するものではない。履歴を書き換える Push は許可しない。

Action Log へ Patch や free-text input を直接展開せず、実行時に Event File を読む。Ref / SHA 等の一部の構造化入力は step env を使用するため、形式検証前にも表示され得る。機密情報を入力しない責務は維持し、入力の Event File 化と送信前の実行可能性確認は必要性に応じた後続 Hardening の対象とする。生の API / Git diagnostics の出力を抑える。GitHub が保持する Event、正規の Commit / PR / Review、既存 Log や Blob の消去を意味しない。過去 Run の rerun は新契約で拒否するが、未改修の過去 Workflow には遡及しない。

## Owner の切替 Gate

1. Nu / Ne の変更を独立 Review と Audit にかけ、Attribution の Stacked PR との統合を検証する。両 Repository と同一 App の他 Installation への影響を確認し、現行運用の停止期間を合意する。
2. 新契約への切替前に旧特権 Workflow の実行を停止し、実行中・Queued Run を解消する。旧 Repository-level Key Secret を除去し、旧 Key の失効・必要な rotation と既発行 Token の有効期間を確認する。旧 revision から新しい Secret を取得できないことを確認する。App の Workflows write を撤去し、他の不要 Permission の削除は実操作の必要性を確認して決める。
3. Public 化前に旧履歴・PR・Actions・Artifact 等を独立 Audit する。公開判断は Owner のみ。Free の Private Repository では保護設定の実効性を仮定しない。新しい特権 Credential を置かず公開へ移行し、main の更新を Owner に限定する保護、PR・削除・force push の制限、各 Environment の main-only branch policy を実際に確認する。保護設定の存在だけで十分とはしない。
4. 確認後にのみ Role 専用 Environment に新 Key を登録する。旧 Repository-level Secret は再作成しない。Client ID は既存 Role 別 Variable。Environment は cdx-develop-privileged / cdx-design-privileged / cdx-review-privileged、Secret はそれぞれ CDX_DEVELOP_PRIVILEGED_PRIVATE_KEY_V1 / CDX_DESIGN_PRIVILEGED_PRIVATE_KEY_V1 / CDX_REVIEW_PRIVILEGED_PRIVATE_KEY_V1。
5. 明示許可された fixture で正当な main dispatch と各 Operation、拒否ケース、ログ、実 Token scope を確認する。再実行は旧 Run の rerun でなく、重複 Operation の状態を確認して最新 main から新規 dispatch。Failure 時に旧 Key を復活させない。

## 検証の分担

通常 CI は合成 Scanner / Git fixtures を使用する。特権 Job の YAML を Ruby 標準の YAML parser（Psych）で解析し、Environment 名、条件式、Credential 参照、Role / Job ごとの Token Permission を検証するため、当該回帰 Test には Ruby も必要となる。合成 Scanner の CI は実 Scanner の検出精度を証明しない。実 Scanner 専用 Test は既存 Protected Infrastructure の `scripts/security/tests/` に配置し、通常の Test Discovery とは分離する。別の非特権 CI（`publication-scanner-tests.yml`）では SHA-256 固定の Gitleaks 8.30.1 を使用し、生成した合成 Credential の複数長・入力形式、専用 Rule、Metadata / Frozen Patch の拒否、正常入力を検証する。実 Scanner の検証も全 Credential 形式の網羅、実 Permission、Environment enforcement を証明しない。Owner の Mac / Codex で `python3 scripts/security/check-publication.py --self-test` と合成データを用いた回帰検証を行う。実 Credential、個人 Path、Session の実値を Test fixture にしない。Independent Reviewer は実装・既存契約・統合を検証し、Independent Auditor は Guard の迂回、過去の露出、設定境界、公開可否に関わる残存 Risk を検証する。結果は対象 SHA と実施環境を区別して記録し、未検証を成功と扱わない。

## Security Assessment の報告境界

Security Architecture / 恒久的な運用規則と、個別の Security Assessment を分離する。Raw Audit Report、未修正の Security Finding、具体的な迂回・再現手順、非公開の保護設定や Credential の状態、公開前の残存 Risk は非公開 Session で Owner / Architect に報告し、通常の PR Review 投稿契約を適用しない。PR、Issue、Comment、Review、Commit Message、Artifact、Repository 内の報告書に無断で転載しない。Private Repository であることや Guard を通過したことだけを公開許可と扱わない。

GitHub には恒久的な設計・修正実装・合成データによる回帰 Test を記録できる。Assessment の記録が必要な場合は、Owner が公開可能と判断した匿名化済みの検証結果・修正概要に限定する。修正済みの Finding でも詳細な報告の公開を自動的には許可しない。Security Review / Audit における非公開報告は、通常 Review の完了報告・投稿義務に対する明示的な例外とする。
