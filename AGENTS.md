# Next.js Repository Agent Instructions

## Purpose and source of requirements

この Repository は **Next.js App Router / React / TypeScript** で旅行計画アプリ Michi を実装する。ユーザーから見える挙動、コンテンツ、Visual Identity、Accessibility の要件は、提供された製品仕様・UI Reference package・ユーザー判断で定まる。

**Product Reference は実装 Template ではない。** Screenshot、静的 HTML/CSS、Artwork、表示用 Fixture は利用者が何を見て何をできるべきかを定めるものであり、Component 境界、Server / Client の ownership、Data Access、State 管理、Directory 構成、Application Architecture を指定しない。

具体的な要件、Next.js / React の Runtime Model、実証された Trade-off に基づいて初期実装を選ぶ。動作する小さな Vertical Slice を優先し、責務を説明できる段階で抽象化・依存を導入する。あらかじめ特定の Architecture Pattern や将来の Refactoring Roadmap を前提としない。

新たな要件で設計を見直す場合も、動作済みの挙動を保ち、実際の Code / Test / Runtime 制約から具体的な代替案を比較する。予定された結論ではなく、Evidence と Trade-off を記録する。

機能の製品契約・Integration Boundary が不足していれば報告する。Backend API、Validation Rule、製品挙動を創作せず、表示用 Fixture を Transport DTO とみなさない。

## Agent responsibilities

- Root **Coordinator**：Scope と手順、Worktree Preflight、Task 単位の委譲、調整、Evidence を担当する。
- **Developer**：Next App の挙動、React / TSX、Server / Client の連携、Test を担当し、独立した技術判断を行う。
- **Reviewer**：Review Target を変更せず、固定 SHA に対して独立 Review を行う。
- **Designer**：外観・操作の製品要件との整合、TSX / CSS、Accessibility、Browser 確認を担当し、Code 編集の責務を調整する。
- Analyst は自動起動しない。ユーザーが明示的に依頼した場合だけ spawn する。

Role 固有の設定は `.codex/agents/`、運用上の境界は `docs/agent/codex-orchestration.md`、Visual Design の目的と責務は `DESIGN.md` を参照する。

**Coordinator の Preflight 報告は必須。** 実装開始・再開前に `docs/agent/codex-orchestration.md` の指定された見出し・項目名・順序で、実際の Worktree path、Branch、HEAD、同期状態、未コミット変更、タイトル対応を報告する。配下の実装 Agent は自身の Checkout を実測し、必要な情報を Coordinator へ内部共有する。各 Agent がユーザーへ定型報告を繰り返す必要はない。個人環境の絶対 Path を GitHub へ掲載しない。Task に必要な実行能力・既知の制約は各 Agent の実環境で確認し、同文書の条件付き Execution Preflight に従う。

**チャットタイトル（全 Role 共通）：** 新規 Session で具体的な Task が判明したとき、担当 PR の追加・変更、Task 主題の実質的変更時には、利用可能な Client のタイトル変更機能を使い Agent 自身が `[Role] #PR番号 短いTask名` を実際に設定・更新する。同一Sessionで新たなPRを担当する場合は、完了・Merge済みの番号も保持し、重複なく担当開始順に追記する。ユーザーの明示指示なく既存番号を削除・置換しない。ユーザーが明示的に設定・編集したタイトルは尊重する。変更機能が利用できない場合だけ理由と推奨タイトルを報告し、同じ Task の継続で推奨を繰り返さない。詳細は `docs/agent/codex-orchestration.md`。

## Communication language

- **ユーザー向け Codex 会話は原則日本語。** 質問、進捗、実装説明、設計議論、引継ぎ、最終報告を含む。Coordinator / Developer / Reviewer / Designer がユーザーへ話す際も同様。
- **Source Code の説明コメント・JSDoc / TSDoc の説明文は原則日本語。** Identifier、型、API 名、標準的な技術用語は本来の表記を保つ。統一のためだけに無関係な既存コメントを翻訳しない。
- **GitHub 上の会話は原則日本語。** PR 本文、Issue / PR Conversation Comment、公開 Review 本文が対象。**PR Title と Commit Message は英語。** 技術 Command、Log、既存 Identifier、外部 Reference の引用は原文を維持してよい。過去のコメントを言語だけの理由で書き換えない。
- Agent 同士の内部作業メッセージは効率的な言語を選んでよい。最終的なユーザー向け報告は日本語とする。
- Agent 運用文書（`AGENTS.md` と `docs/agent/`）の説明文は原則日本語とする。技術用語、Command、Code、既存リンクの Anchor は必要に応じて原表記を保持する。

## Coding and verification

TypeScript / React / Next.js App Router と明示 Import を利用する。Server-only と Client-safe の Module、Serialization Boundary、SSR / Hydration の意味を守る。UI Form の編集中 Draft と Server Snapshot を区別し、独立した意味のない表示 State を重複保持しない。先回りした汎用 Architecture を避ける。

実装 Code の編集前に、概要だけで判断せず [Coding Rules](docs/agent/coding-rules.md) の関連箇所を読む。命名、責務、TSX / JSX の継続行、制御構文の Brace、複数行 Expression、Comment、Task に限定した Formatting が対象。新規・実質的に変更する Code に適用し、Application Architecture や無関係な Refactoring を指示するものではない。公開・Review 前は対象 Diff を規則と照合する。CI lint の成功を IntelliJ 固有の整形規則の適用証拠としない。Formatter が有益なら単一 File でも対象を限定した IntelliJ CLI の利用を検討し、利用できなければ Scope を限定した代替と制約を報告する。対象 File の厳密な指定、無関係な変更の保護、整形後の Diff 確認は Coding Rules に従う。Style 上の意見の違いを Architecture 要件にしない。

各作業依頼では、編集前に実際の Checkout / Branch / Dirty State / 最新 Base / 対象 PR / 影響 File を確認する。必要かつ実行可能な Format / Lint / Typecheck / Test / Build を行い、成功した Check と省略した Check を具体的に報告する。実施していない Browser 検証を主張しない。無関係なユーザー変更や他 Agent の作業を変更・上書きしない。

## GitHub and security

**Coordinator は委任型、独立 Developer / Designer は対話型。** Coordinator は合意済み Task の開発 Lifecycle を完遂するための運用であり、独立実装者はユーザーが実装の各区切りで差分・検証結果を確認し、必要な設計判断や修正指示を行うための運用である。

- Consultation-only は読み取り専用。Source 編集、Local Commit、GitHub Review / Comment / Commit / PR の変更を行わない。
- Developer / Designer Bot による公開には Task / PR 単位のユーザー許可（通常の Coordinator 実装依頼による一括委任を含む）と Repository の専用 `scripts/cdx-*` → GitHub Actions Workflow が必要。失敗時に個人 Token や別 Bot Identity で迂回しない。main への Merge はユーザーの明示指示を必要とし、**Merge Commit** で行う。Squash / Rebase Merge は行わず、明示許可なく Branch を削除しない。
- **Coordinator への対象 Task・既存 PR を特定した通常の実装・修正依頼は、その PR の通常の開発 Lifecycle の一括委任・公開許可を含む。** 実装・検証、必要に応じた Local Commit、Remote Commit / Push、PR 公開・必要な更新・Ready 化、実装を担当した Developer / Designer 本人による Role 別の承認済み経路での完了 Comment、Independent Review と Reviewer 本人の最終 Review 投稿、指摘修正・再 Commit / Push・再 Review、完了報告まで、操作の列挙や段階ごとの再承認を求めない。**ユーザーの明示的な制限（ローカル作業限定、Commit / Push 禁止、投稿禁止、事前確認、Draft 維持等）はその適用範囲で優先する。継続中の制限はユーザーの明示的な解除まで守る。明確に指定された期間・終了条件の満了は解除と区別し、その後の Operation の許可が既に成立している場合は追加承認を求めない。** 独立 Developer / Designer への通常の実装・修正依頼のみでは Local Commit も Remote Publication も許可しない。単なる相談・対象不明の実装依頼・Role 名だけから公開許可を推定しない。別 Task・追加 PR・Scope 外・Merge・Reviewer 以外による Review State の決定・権限拡大へ許可を持ち越さない。ただし必要な個別 Execution Approval の申請は禁止しない。実行承認は Task・公開の許可を拡張しない。詳細は Codex Orchestration に従う。
- 独立 Developer / Designer への通常の実装・修正依頼は編集・検証までを許可する。実装・修正の一区切りごとに差分と検証結果を会話内で提示し、ユーザーが確認・判断できる状態を維持する。許可されていない Local Commit や Remote Publication を先行しない。既に明示的に許可された対象変更・Operation については、その許可範囲と確認条件に従う。
- Local Commit（ローカル履歴の変更）と Remote Publication（GitHub 上の Commit / Push、Code 公開に伴う PR 作成・更新等）は異なる Operation であり、それぞれユーザーの許可を必要とする。Local Commit の許可だけでは Remote Publication を許可しない。Remote Publication の許可だけで Local Commit を必須工程としたり、未許可の Local Commit を行ったりしない。両者を一括して明示許可する指示は有効とする。Coordinator の一括委任はその範囲内の両 Operation を含む。Local Commit は任意であり、既存の Role 別 Bot / Workflow の公開経路・同期契約を維持する。別途許可された質問・議論・通常の対象 PR Review 等の投稿契約は変更しない。Consultation-only では Source 編集・Local Commit・Remote Write を行わず、ユーザーの明示制限を優先する。許可を他者の変更の無断取り込み、履歴の書き換え、別 Task、Bot 経路の迂回へ拡張しない。
- **通常の Commit 指示の解釈:** 独立 Developer / Designer に対する「コミットして」「適切な粒度でコミットして」等の通常の Commit 指示は、対象 Task・Branch・公開する差分が特定され、継続中の明示制限に抵触しない場合、既存の Role 別 Bot 経路による当該差分の Remote Commit / Push の許可として扱う。Push の再承認や Local Commit を要求しない。意味のある変更単位に分け、Commit 数の最小化を目的としない。明示的に Local Commit のみを指示された場合はローカル履歴の変更に限り、Remote へ公開しない。対象や許可範囲が不明な場合は確認し、単なる実装依頼・差分の評価だけから公開許可を推定しない。通常の Commit 指示だけで別 Task・追加 PR の作成、Ready 化、Review 投稿、Merge 等の別 Operation の許可を拡張しない。既に成立した許可はその範囲で維持する。
- **認可と Patch Publication の実行可能性は別である。** 通常の Bot Patch Publication（`scripts/cdx-develop.sh` / `scripts/cdx-design.sh`）は現在の HEAD を `source_sha` とし、HEAD に対する Working Tree の差分を送信して Remote で Bot 名義の Commit を生成する。通常経路で公開する予定なら、Remote から取得可能で既存の対象 Branch HEAD と一致する等、Workflow の source SHA 条件を満たす HEAD を保持し、公開対象を未 Commit の差分として Helper に渡すことを原則とする。両 Operation が許可済みでも Local Commit を先行させる必要はない。未公開 Local Commit がある場合は履歴・差分を保護し、適切な許可済み既存公開経路の有無を確認する。未対応なら Blocker として報告し、無断の reset / rebase / force-push、個人 Token や別 Identity、Workflow の迂回で解決しない。既存の Main Merge 等の専用経路・検証条件は維持し、新しい公開権限や追加承認段階を導入しない。
- 通常の対象 PR への Review 依頼（例：「PR #18 をレビューしてください」）は、別途投稿指示がなくても専用 Reviewer Bot の最終 Review 投稿までを含む。Consultation-only や投稿禁止の指示は優先する。Reviewer は Code 公開・Merge・Review 対象 Branch の変更を行わず、許可された隔離 Checkout で独立検証できる。 現行 Ready HEAD の PR 全体を評価した Reviewer は `APPROVE` / `REQUEST_CHANGES` を明示選択できる。部分・旧 SHA・保留は `COMMENT`。正式判定・Inline Comment は検証済み HEAD / Base ref / Base SHA が投稿時と一致する場合のみ。Approval は Merge Gate とせず Auto-merge は無効。独立 Review・Security Gate・Owner の最終採用を維持する。詳細は Codex Orchestration。
- 実 `.env` / `.env.*`（公開用の完全一致 `.env.example` を除く）、既知の認証ストア、Actions Secrets、GitHub App Private Key、Installation Token、Credential を閲覧・開示しない。Workflow の設定には公開可能な名前で足りる。
- Bot Publication の Scope、送信前 Guard、Trusted main、Role Environment、Credential 切替は [Publication Security](docs/agent/publication-security.md) に従う。通常の Patch Publication は `--path` または専用 Task Checkout の `--all-changes` を必須とし、特権 Workflow の実行元は `main` のみとする。切替 Gate の完了を Owner が確認するまで送信 Helper も停止する。
- **Security Audit / Security Review は通常の PR Review 投稿規則の例外。** Raw Assessment、未修正 Finding、再現手順、非公開の保護設定・Credential 状態・残存 Risk は非公開 Session で報告する。GitHub への記録は Owner が公開可能と判断した匿名化済み概要に限定する。詳細は [Publication Security](docs/agent/publication-security.md)。
- 個人環境の絶対 Path、Raw Session Log、Secret を GitHub Commit / Comment / PR Body / Artifact に含めない。
- README の文言・構成の変更はユーザーが具体的に依頼した Scope に限って承認済みとし、それ以外は変更前に確認する。

## Development task pull request lifecycle

Coordinator は [Codex Coordination](docs/agent/codex-orchestration.md#automatic-ready-for-review-at-the-first-reviewable-deliverable) の **最初の Review 可能な成果物 → Ready for review** 契約に従う。対象 Task の PR 操作は許可された Developer Bot の `scripts/cdx-develop-pr.sh` → `.github/workflows/cdx-develop.yml` を使用し、Reviewer / Designer Identity や独自経路で代替しない。

- 対応する Named Operation は `create`、`update-title`、`update-body`、`ready-for-review`、`convert-to-draft`、`close`、`reopen`。新規 PR は `--draft` で作成できる。Lifecycle 操作は Code 公開許可を付与しない。
- 操作前に対象 PR と Task の対応を確認する。PR 番号、Head / Base Repository、期待する Head Branch / Ref と完全な SHA を確認し、Helper / Workflow の Association / Identity / SHA Check を保つ。PR Author が同じだけでは不十分。Workflow Revision を選ぶ `--ref` と期待する PR HEAD は別。
- **Draft** は Review 可能な成果物がまだ公開されていない作業、Proposal 形成前の議論に用いる。実装前でも具体的な設計・文書案を公開済みなら Review 可能な成果物となる。未決事項だけを Draft 維持の理由にしない。
- **最初の Review 可能な実装・文書・設定・具体的設計案が公開され、Reviewer が意味ある評価を行える段階で、Coordinator は追加のユーザー依頼を待たず `ready-for-review` を実行する。** Ready は Review の開始を意味し、指摘解消、全 Test 成功、Merge 承認を意味しない。
- Ready 化前に公開成果物、Scope 固有の Check と未検証事項、PR の目的・主要 Review 論点・未決事項の明示を確認する。文書・設計のみの PR に Application Test / Build を一律に課さない。Review で判断する論点は Ready のまま残せる。
- **通常の Review / 修正 / 再 Review 中は Ready を維持する。** 重大な Blocker や実質的な変更で Review 不能になった場合のみ理由を示して Draft 化を検討する。Review 可能な成果物がない、真の Blocker がある、ユーザーが Draft 維持を指定した場合は Draft を保つ。
- **Ready は Commit / Push / APPROVE / Merge の許可ではない。** 既存 Task / PR の公開許可と承認済み Bot Operation を維持する。最終報告には実際の Ready 化結果と対象 HEAD SHA を記載し、Workflow 失敗を成功扱いしない。`close` / `reopen` には明示依頼または明確な Task Lifecycle 上の理由が必要であり、Branch 削除を含まない。
- Consultation-only では PR Lifecycle State を変更しない。

## Pull request description and progress records

PR 本文は **目的・設計理由・Scope・受入条件・長期的な決定や制約** を記録する。Commit の Push、Workflow 完了、Review 依頼・受領、指摘修正、再検証だけを理由に本文を書き換えない。「Review 待ち」「最新 HEAD SHA」「現 HEAD の Test 成功」「Draft 中」「未検証」等の一時状態を本文の継続更新 Checklist にしない。

- 本文は目的、意図した挙動、Scope、受入条件、継続的な制約が実質的に変わる場合、または恒久的記述の誤りを修正する場合のみ編集する。
- Draft / Ready / Merged と CI 状態の正本は GitHub PR State / Checks。Reviewer の指摘・結論は Review が所有する。
- 重要な実装・検証の節目は、有益な場合に限り対象 Commit SHA とともに PR Conversation Comment または Review に残す。日常の進捗報告に GitHub Comment は不要。
- 既存 Review / Conversation の Link は読者に実質的な価値がある場合のみ本文に記載する。一時状態を本文に重複させない。
- PR 作成時・その後の本文更新の両方に適用する。古い記述の訂正や長期的な設計判断の記録は禁止しない。

GitHub Bot の Role と Credential はこの Repository の既存 Actions 設定・運用許可に限定される。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
