# TravelPlan Create / CommandExecution — 実装計画・設計協議

2026-12-08 / 初期提案。以下は本 Vertical Slice の設計協議用であり、現行 main の実装や恒久的な Architecture Specification ではない。決定済みの意味契約と、実装前に協議する具体案を区別する。

## 1. 目的・基準

Ne の初期独立設計を経て、共通の CQ Architecture Philosophy と Semantic Contract を React / Next.js の実行モデルに合わせて検証する。Nu の Framework-independent な実装は原則直接移植し、名称・責務・型・意味契約・Concept-owned Operations・JSDoc・対応 Test を維持する。不要な業務 Scope を削減し、React / Next.js 固有の機構のみ適応する。Nu の全 Architecture / 文書を一括移植しない。比較可能な React State ベースの初期実装を残す。

- Ne 基準 main: [17f201e](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/17f201e9b2d0c20d1107a7766d3b0b51b0982a4e)。
- 現行 AGENTS.md、DESIGN.md、docs/agent/coding-rules.md、codex-orchestration.md、既存の docs/architecture-evolution/ と実装を優先する。Ne には Nu と同型の体系的な docs/architecture/README.md を現時点で確認できていない。確立した契約を本計画と区別して記録する。
- Nu 参照基準: [b6130c8](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/tree/b6130c8b92022d761fcb1e62ae4d5915b266cd0b) の [CQ specification](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/blob/b6130c8b92022d761fcb1e62ae4d5915b266cd0b/docs/architecture/03-cq-usecases-and-execution.md)、CommandUseCase / CommandExecution / createCommandExecution / watchCommandExecution、TravelPlanContentForm、Create UseCase / Page、Temporal Status。参照は今回の必要範囲に限る。
- Product Reference: [Nu #135](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/pull/135) の [package @ 09fd30f](https://github.com/gachakra/nuxt-cq-usecase-to-ui-state-architecture/tree/09fd30f5ea9d3cee771962be005f40e563b00044/docs/next-ui-reference/plan-create/package)。参照元 b6130c8。静的 HTML/CSS、behavior.md、表示 Fixture、Assets、License は製品参照であり実装 Template ではない。正式受入済み Revision を調整してから package/ の内容のみ docs/ui-reference/plan-create/ へ移送する。coordination/ は対象外。Screenshot の未公開分や第三者著作物を無断追加しない。暫定資料では高さ180px以下の Toast Close Focus 輪郭の最終確認が残る。正式移送前の設計参照と最終 Handoff を区別する。

## 1.1 直接移植方針（決定済み）

固定 Nu SHA b6130c8 を実装資産の出発点とする。新規設計案より既存の Framework-independent 実装を優先する。import alias / root path とテスト Runner の適応は業務 Semantics の変更と区別する。

| 移植元 Concept | 方針 |
| --- | --- |
| CommandUseCase、ExecutionStatus | 同じ契約・名称を維持 |
| TravelPlanTitle、TravelPlanId、RegionId、DateTimes、YmdFormat、Strings、Uuids | 既存実装を優先。必要な依存と Unit Test を確認 |
| TravelPlanContent、TravelPlan、TravelPlanInvariantError、DomainInvariantError | 6基本項目と ID / 地域 Invariant を残し、Visit 固有の処理を除外 |
| TravelPlanInput、TravelPlanCreateUseCase、TravelPlanRepository.create | 既存の名称と Domain Input/Output を維持。Visit 引数を現行契約から除外（保持方法は §1.2）。Create の Output は TravelPlan（ID だけの新規 Result 型は作らない） |
| TravelPlanContentForm、TravelPlanContentFormValidation、formatDestinationRegions | Context 内 presentation/view-models、validations、converters の責務と Concept-owned Operations を維持。Visit / Edit 固有操作のみ除外 |
| RegionId / Region | Nu の Place Kernel が所有する地域 Identity・カタログを起点とする。UI Fixture を runtime の正本にせず、Place/Spot 全体を持ち込まない |
| Client / Server の TravelPlanCreateRequestSchema、TravelPlanResponseSchema、DestinationRegionIdsSchema、TravelPlanDateSchema、TravelPlanMapper | Zod・snake_case DTO・presence・validation の方向・mapping を維持し Visit 固有部分を除外。Client と Server の検証境界を保持 |
| TravelPlanCreateUseCaseError、TravelPlanRepositoryError、各 Error 定義、AppError / UseCaseError / RepositoryError / ErrorTranslation | 必要な純粋実装と cause/trace の契約を直接移植。Visit/他 Operation 固有の分岐を削減。標準 Decorator の toolchain 対応を検証し、必要なら明示 catch で同じ意味を維持 |
| UiError | 同一 runtime の UseCaseError から安全な文言へ変換する純粋部分を優先移植。Nuxt/H3 hydration 固有分岐・未使用機構は除外。Watcher における投影の契約を協議 |
| TravelPlanTemporalStatus と表示変換 | 純粋な日付分類を直接移植する候補。ready 廃止の製品判断と独立。Archive は未導入 |
| 関連 Test | Nu の invariant・値境界・Form・mapping・Error・Create/List flow の assertion を保ち、Visit 等の対象外と Vue/H3/Vitest 固有 harness を除外・適応 |

既存 Ne の読み取り契約（AbortSignal、Home/List の表示・順序、visitNames、cover 選択、開発用 Fake）を維持するため、Summary と canonical TravelPlan の差異は明示的に設計する。無理に同じ型へ統合しない。

実装報告では各主要 Abstraction の出典 path / 固定 SHA / Ne path / 変更理由 / Test 対応を記録し、(1) 無変更移植（パス変更のみは別記）、(2) Scope 削減、(3) Framework 適応、(4) Ne 整合、(5) 設計改善候補を区別する。複数の分類に該当するときは変更単位で理由を分ける。未検証の移植を成功扱いしない。

## 1.2 段階的移植と Scope 外処理の扱い（決定済み）

今回の研究対象は Framework 間の移植性に加えて、段階的な機能導入に対する Architecture / 業務仕様 / 型契約の安定性も含む。本書の「Scope 削減」は有効な実装・契約から対象外機能を除くことを意味し、必ずしも元のコードをすべて物理削除することではない。

後続 Vertical Slice で復元する意味のある処理は、適切な場合に限りコメントアウトして保持してよい。削除・コメントアウト・ファイル単位での移植見送りを、以下の基準で個別に判断する。

- 後続の機能導入時に復元する具体的な意味があるか。
- Nu の固定 Revision との差分や段階導入の経緯を把握しやすくなるか。
- 現行コードの可読性、責務、型安全性を損なわないか。
- 現行の有効な契約と将来候補を混同しないか。

例えば Visit の Domain Validation / Application Operation / Form Model の項目は、関連する有効コードの文脈が残り、復元箇所を理解する助けとなるなら保持候補とする。反対に、Visit 専用ファイル群や今回の実装から独立した Budgeting / Edit 等は、復元時に固定 SHA から取得する方が明快であれば移植を見送る。すべてを機械的にコメントアウトしたり、未使用の依存や型・実行経路を有効なまま残したりしない。既存 Ne の Visit 表示データは今回も有効な読み取り契約として維持する。

コメントには必要に応じて対象機能・無効化理由・復元時に確認すべき契約を明記する。将来の処理を示すコメントは、現行の公開型、実行時 Validation、HTTP Schema、依存関係、Test の受入条件を拡張しない。コメントアウトされた処理は未検証の将来候補であり、現行の正式契約でも無条件の採用決定でもない。型を緩める、ダミー値を補う、Scope 外の依存を実行するなどして、将来コードとの互換性を先取りしない。

移植報告の Scope Reduction 内で、削除 / コメント保持 / ファイル単位の移植見送りを区別し、出典 SHA・対象 Concept / Path・判断理由・関連 Test を記録する。後続 Vertical Slice では保持した処理を再評価し、無変更で復元できた部分、Scope 拡張に伴う変更、型・責務・依存・Invariant の再設計が必要になった部分とその理由、復元後の検証結果を研究記録に残す。コメントを外せたことだけで復元成功とみなさない。

## 2. 製品 Scope（決定済み）

/travel-plans/new を既存 Home / PlanList の入口から利用可能にする。Create Page、プラン名、行き先地域複数選択、出発日、任意帰着日、補足説明、Highlight、Validation、保存・Feedback・Navigation・Responsive・Keyboard / Accessibility。

- 初期 region の反復 URL 値は既知 ID を初出順に重複除去し初回だけ読む。直接アクセス時は空。初回選択でタイトル「地域名・地域名への旅」を生成し、生成済み・手入力・消去後は上書きしない。地域の選択・検索・候補表示・IME・Focus の具体契約は behavior.md に従う。
- Title は trim 後1〜80文字（JS文字列長）、既知の9地域を1件以上重複なく選択、実在 Gregorian YYYY-MM-DD（0001〜9999）、任意帰着日は出発日以上、Highlight は各非空（trim しない）、説明は任意。両日付が有効かつ逆順なら入力確定時のみ交換。同日・過去日可。保存時にも検証。
- 作成不可の送信拒否。Highlight の通常 Enter で暗黙 submit しない方向（元画面からの変更候補）。IME 確定操作、他の Keyboard 操作、保存ボタンと native form semantics を維持する。
- 成功は「旅行プランを作成しました。」、今回の遷移先は /travel-plans（Detail 未実装）。通常 GET で作成済み Plan を表示する。失敗時は全入力保持、Focus 復帰、再送。入力拒否の候補「旅行プランの入力内容を確認してください。」、利用不可と一般失敗を区別する。
- 保存開始から Route 切替まで Header / Toast を含む全画面操作抑止。「旅行プランを保存しています…」。遷移先 Query の完了は待たない。未保存確認は追加しない。成功済みの POST は再送しない。
- 対象外: Visit（場所取得・保存依存も含む）、Budgeting、Detail / Edit、Home Region Picker と開始入力 State、Analytics、DB、TanStack Query、汎用 Form Framework、CQ 全体の一括再編。後続 Home では成功時のみ開始入力を初期化する製品契約を実装する。

## 3. 現行 Ne との整合

- framework/query/ の QueryOperation<Data> は execute(options?: QueryInvocationOptions): Promise<Data>。useQueryExecution は取得元 identity / AbortController / 古い結果の抑止と initial pending / refresh(): boolean を所有。QueryUseCase へ改名するが、Query の挙動は変更しない。Query 再実行の pending guard と必須 refresh の分離は将来検討（今回は遷移先の新規 Query で取得）。
- TravelPlanListUseCase は private class + 公開 DI Hook、useState lazy initializer で Repository の寿命に固定。Repository は list のみ。HTTP GET no-store、900ms サンプル遅延、日付の形式検証、server-only Fixture。既存 Fake は list の Queue と Abort を持つ。
- UI は app の Route Composition → Context Provider → ui/components/TravelPlan/...。ui/layouts/Shell は Server Component、Header に ReactNode Navigation を注入。既存 LoadingRegion は local / Header 下 coverage のみであり全画面 Modal ではない。ToastContainer は Shell 寿命で現在 error 用（autoClose:false / role:alert / aria-label:エラー通知）。Create で success status / 2500ms を安全に追加し、error と lifetime を維持する。共通 CSS / Assets は必要な差分のみ。NavigationLinks は exact pathname で Active 判定しているため Create では一覧を aria-current=location とする契約へ対応し、一覧自体は page のまま。
- Summary は ready:boolean、startDate/endDate:string、regions/visitNames。PlanCard は ready を準備完了/下書きに、日付を常に2つの time で表示する。Home は endDate < today を除外、ongoing を endDate 順、upcoming を取得順で最大3件。日付の optional 化は全参照先と Test を追随する。

## 4. CQ 契約（決定済み）

CommandUseCase<Inputs extends unknown[], Output> の execute(...inputs: Inputs): Promise<Output> は命令的 Application Operation。React State / Hooks / Navigation / Toast / Query refresh / Execution State は持たない。TravelPlanCreateUseCase は既存 DI Hook 方式。QueryOperation を QueryUseCase に改名し、Abort 契約は保持。

CommandExecution<Data, Inputs> は data/error/status/pendingCount/isIdle/isPending/isSuccess/isError/execute/clear を公開する。execute の戻り値は Promise<CommandExecutionCompletion<Data>>、type: success + data または failure + error の discriminated union。undefined / void 成功も failure と区別する。Error は同一 instance、非 Error の throw だけ cause 付き native Error に wrap。

各 execute は独立、開始 +1、完了 -1。後発・先発どちらの完了も捨てない。最後の完了 outcome が data/error を決め、未完了があれば status=Pending、全件完了後は outcome に従う。clear は outcome のみ消去、未完了件数・実行・通知に影響しない。開始時に既存 outcome を消去しない。status と flags は単一 Snapshot から導出する。UI 多重送信 guard は Execution ではない。Server-side ordering は別契約。

useCommandExecutionWatcher は Invocation 固有 Result から Toast / Navigation / Focus / refresh 等の命令的反応を行う。購読後の各完了を有効な Subscriber に一度ずつ、過去の replay なし、解除後の新規通知なし。宣言的 UI State のコピー、単一最新 completion の Effect 監視、State Updater 内の副作用を禁止。Watcher failure は Application Operation failure とは別。

## 5. CQ 配置（決定済み）と React 実装案（協議対象）

```text
src/framework/cq-execution/
  usecases/QueryUseCase.ts
  usecases/QueryInvocationOptions.ts
  usecases/CommandUseCase.ts
  shared/ExecutionStatus.ts
  query/QueryExecution.ts
  query/useQueryExecution.ts
  command/CommandExecution.ts
  command/CommandExecutionCompletion.ts
  command/useCommandExecution.ts
  command/useCommandExecutionWatcher.ts
```

CQ の発展方向が明確になったため、既存 framework/query を framework/cq-execution/query へ移し、usecases / shared / command と同じ Concept の配下に直接集約する。中間段階は設けない。QueryUseCase と、その execute 引数の QueryInvocationOptions は usecases に置く案（UseCase 契約が Execution に逆依存しないため）。既存 Query の Abort / refresh semantics は変更せず、import と境界 Test を追随させる。Command 用 ExecutionStatus は Nu の as const + 同名型を直接移植する。内部通知源を別ファイルにするかは実装責務による。

- useState<CommandSnapshot<Data>>({pendingCount:0,outcome:undefined}) を唯一の表示 State とし、開始/完了/clear は pure functional update。outcome は completion union。execute は UseCase の await だけを try/catch、開始時に選んだ UseCase を invocation ごとに保持。完了時に Snapshot 更新を enqueue → completion を通知 → invocation Result を返す。Callback から同期的に更新後 Snapshot を読める保証は設けない。
- 各 Hook mount の stable event source（lazy useState で生成した Listener Set 等、data/error/pendingCount は保持しない）。公開 snapshot object の参照を購読 key にしない。低レベルの read-only subscribeCompletion(listener): unsubscribe を CommandExecution に追加する案。publish は内部限定。毎回新しい completion を発行。fan-out は発行時点の購読リストを使い解除済み Listener を飛ばす。callback の同期 throw / Promise rejection を個別に診断し、他 Listener・結果・件数に影響させない。Async reaction の完了を execute が待たない。解除は既に開始済みの async reaction を取消すものではない。
- Watcher は commit phase の購読と cleanup（useLayoutEffect 候補）。React 19.2 の useEffectEvent を購読 Effect 内の bridge に使い最新 committed callback を読む案を優先検証する。実際の lint / React version と Effect Event の利用制約を確認。必要なら commit phase に callback ref を更新する案。render 中に ref を書き換えない。購読の有効期間は setup から cleanup まで。Strict Mode の setup/cleanup 再実行でも重複しない。完了は React の render / batching と独立。
- UseCase は Provider scope で安定。Execution identity は mount scope とし、UseCase が変わった時の新旧 invocation の扱いを明文化する（候補: mount 内は同じ集約、各 execute は呼出時の UseCase を使う。意図的な scope reset は key/remount）。古い invocation を無効化しない。unmount 後はその Component の表示 State は利用されず、その Subscriber は反応しない。送信済み operation の完了と戻り値は維持する。別の有効な購読者まで無条件に抑止しない。stale handle を新しい処理開始に用いることは保証外とする案。
- Nu watcher の onFailure は UiError へ変換する。直接移植方針により必要な純粋 Error / Translation / UiError を導入候補とし、Nu の onFailure(UiError) の契約を維持する方向で協議する。Execution の data/error/Completion には raw Error を保持する。Nuxt/H3 固有の投影や logger 全体を機械的に移植しない。React State 方式で解決不能な問題を実証した場合のみ external store 比較を提案する。

## 6. Form / Domain / HTTP / Server の案（協議対象）

- Nu の Context 所有 TravelPlanContentForm / TravelPlanContentFormValidation を直接移植し、Form State は Page-local immutable とする。new / initialTitle / isValid / orderDates / toInput を維持し、Visit / Edit 固有 Operation は有効な契約から除外する（保持方法は §1.2）。UI 固有の title initialization flag、Region Picker の検索語 / 開閉 / active option は保存対象ではない。Nu の RegionId / Region を必要範囲で移植し、表示 Fixture を Runtime の正本にしない。RegionPicker は controlled selected IDs、local interaction、Stacked のみ。将来 Home で共有し得る範囲のみ抽出。Highlight の行 identity / focus は index の DOM 再利用による誤操作を防ぐ。isValid/canEdit/canCreate は導出。
- Form → TravelPlanInput → TravelPlanCreateUseCase → repository.create(TravelPlanContent) → TravelPlan。Nu の Input / Content / Entity / title / UUID v7 ID を維持し、Visit 引数・関連 Invariant を現行の有効な契約から除外する（保持方法は §1.2）。帰着日は own property + undefined、DTO は required end_date:null。description は Nu の optional property / absence / own undefined / DTO null を区別する契約を維持し、Form の toInput は空文字を own undefined へ写す。配列は独立 snapshot。Form / UseCase / Domain / HTTP の責務を混同しない。
- HTTP POST /api/travel-plans は JSON Schema を検証し、201 + server-generated id。Zod を追加する案を優先、locked dependency を確認し既存 GET Response も optional date を含め整合させる。request shape と response shape を分ける。実在日、逆順、重複/未知地域、型・長さ、空 Highlight を server でも検査し Nu と同じ schema validation failure は 422 を基本とし、JSON parse failure 等の transport-level 400 と区別する。不正時は一切保存しない。Nu の Error / Translation を必要範囲で移植し、request rejection と invalid response の区別、cause / HTTP status / traceId の保持、安全な UI message を維持する。503 の文言を区別し内部 Error message を表示しない。
- 既存 TravelPlanRepository と HTTP Provider を拡張。既存 FakeDataSource が同じ interface を実装しているため create をどう支えるか明示する（候補: 今回は list test 専用の fake に明示的な unsupported create、別 create test は injection/HTTP mock。通常 Create に test harness を混入しない）。契約の分割は実需で判断し fake success を偽装しない。
- server-only の Sample Data Source を GET/POST が同一 route handler module から利用。fixture seed を不変に保ち、作成済み full content を保存して一覧 DTO に projection。ID 発行・validation 後の append は同期的な一貫した変更。Response の失敗/通信断で結果不明となる場合に再送で重複し得る制約を明記し、今回はサーバー冪等性を保証しない。Node runtime の単一 process を実測範囲とし process/worker/HMR/restart/serverless 間の共有・永続性を保証しない。無条件に globalThis singleton を導入しない。Test ごとに独立 data source を生成できるようにする。GET no-store と既存 dev Rewrite / production guard を維持。

## 7. 帰着日と Status の案

endDate:string|undefined（必須 own property）へ変更。Nu の canonical DTO は end_date:string|null。description は optional presence を維持する（帰着日と同じ必須キーにしない）。PlanCard は未定時に空 time を作らず「帰着日未定」を表示する案（既存の見た目に合わせる）。Home は JST 基準日: startDate > today は Upcoming、endDate が存在し today より前は Past、その他は Ongoing（予定期間内で実際に旅行中とは断定しない）。Ongoing の確定帰着日を昇順、未定は末尾、同値/未定同士・Upcoming は取得順を維持する候補。Nu の TemporalStatus の意味と整合し、基準日を明示的に渡す。Boundary / UTC 日付や不正日付の Test を追加。

ready は現行 UI の「準備完了/下書き」の唯一の根拠であり、現時点で業務上の遷移操作・判定規則がない。今回新規作成の初期値を false として維持する最小案と、根拠のない準備状態を除去し TemporalStatus へ切り替える案を比較する。後者を推奨候補とするが既存製品表示・fixture/DTO の変更なので Principal Architect と協議。Archive は実データ・操作がないため導入しない。日付分類の導入と ready 廃止は別の決定。

## 8. 全画面 Loading と Navigation の案

Create Page が Command State と Navigation State を所有。useTransition で router.replace('/travel-plans') を起動する候補（push か replace かは協議、成功後の Create 履歴を残さない replace を推奨）。router.push/replace は await できる route completion Promise ではない。usePathname / Route subtree unmount / transition 状態を実測し、遷移先の取得完了と分離する。React [useTransition](https://react.dev/reference/react/useTransition)、[useEffectEvent](https://react.dev/reference/react/useEffectEvent)、Next [useRouter](https://nextjs.org/docs/app/api-reference/functions/use-router)。

- Command success watcher で成功通知と Navigation を開始。isPending(command) || isNavigating を全画面抑止へ導出し、success の反映と navigation 開始の間に隙間がないことをテストする。UI の同期 submit gate（ref 候補）は同一 render 中の再入抑止だけを担い表示 State として扱わない。失敗で解除、成功後は再 POST を禁止する。
- Query LoadingRegion を全画面 Modal とみなさない。Create scope の native dialog.showModal() / top-layer + scroll lock / focus 管理を候補にする。Header/Toast/背景/Tab/Escape/Scroll を抑止し、low viewport / IME / reduced motion を確認。既存 LoadingIndicator を再利用。Root Shell に Create State を持ち上げる必然性がなければ行わない。cleanup で scroll lock を解除し、失敗時のみ有効な元の起点へ Focus を戻す。
- Navigation が中断/失敗した時は block を解除し、成功済みとして編集/再送禁止を維持。安全な一覧へ進む再試行（POST ではなく Navigation のみ）を提供する案。永続 Loading を避ける有限の待ち時間/回復 UI と、遅れて route が commit する場合を設計協議する。Router の cancel を偽装しない。Native modal は browser の Back/Reload まで止めない。
- 成功 Toast は route を跨いで保持、role=status/2500ms（hover/focus loss pause）、Error は従来 role=alert/manual Close。現行共通 container の aria-label と狭幅/短高 Focus を新契約に必要な範囲で調整。既存 Header のルーティング分離を維持。

## 9. 実装前の協議・検証

主な未決事項: (1) subscribeCompletion の公開境界、最新 callback と reentrant / unmount の契約、(2) 必要な Error / UiError / Decorator の移植範囲と診断、(3) ready / temporal labels と未定日 sort、(4) sample persistence / DTO / Fake write の方針、既存の sample-* / referenceId と Nu の UUID v7 の整合、地域コードと表示名・visitNames を維持する Summary projection、(5) navigation pending の検出と失敗・中断回復、(6) Enter / IME と正式 UI Handoff。提案を採用済み規則にしない。

段階: 設計協議・正式 Reference 移送 → CQ contract + Hook/Watcher + Test → Form / domain / HTTP / sample source / 既存 Query optional-date 対応 → Create UI / Region Picker / Modal / Feedback → 統合・独立 Review。意味のある単位で Commit。Agent Rules に従い、固定 SHA の独立 Reviewer が実装者の結論を追認するだけでなく React / Next.js での自然さを評価する。実装開始前は Draft で設計協議し、具体案の Review に移る段階の Ready 化は現行規則と指示に従う。Merge は Owner 承認が別途必要。

### Command Test
Idle、成功/失敗/同期 throw/void、Error identity/cause、開始時 outcome 保持、並行と逆順完了・aggregate count/status、最後の完了 snapshot、clear 中の完了、同一 Output/Error の複数通知、同一 batch 複数 completion、複数 Watcher、購読前/解除後、callback 更新/abandoned render、Strict Mode、Unmount 後の Promise result、callback sync throw/rejection と他 Listener、reentry。React happy-dom/act の既存方式を活用し、実ブラウザで必要な境界も検証する。

### Vertical Slice Test
Form 初期化/地域 prefill・初回タイトル・上書き防止・検索候補・chip/Highlight Keyboard Focus・IME、日付交換/未定/同日/不正日付、Validation と再入 submit、POST 201 / 400 (不正 JSON) / 422 (入力拒否) / 503、DTO null/undefined own property、Server mutation 不正時なし、GET 取得と新規一覧表示・Home の optional date。Sample source の実開発/本番 runtime で POST→GET と新規一覧 mount を確認。保存中に Header/Toast/Tab/Escape/Scroll を抑止、成功後 Route 切替までの連続 Loading、遷移先 Query 開始時の解放、中断時の回復、失敗の入力保持・Focus・再送。Desktop/Mobile 320px、短高180px、SSR/Hydration、既存 Home/List / dev test routing / production guard、既存 Toast/Loading の回帰。IME 実機等の実施不能範囲を明示。Visual 差分に必要な検証を行い共通 UI の不要な全画素比較はしない。

Lint / Typecheck / Node tests / Build、実ブラウザ・HTTP、CI、git diff --check、独立 Review を固定 Revision で区別して報告。移植元 Test の assertion と Ne での検証結果・差分理由を報告する。確立した恒久的契約は Ne の Architecture Specification として別記し、Nu #96 の invocation return / watcher、Nu #45 の refresh 問題への知見還元は実測後の提案とする。

## 10. Principal Architect 中間 Checkpoint（2026-12-08）

[Principal Architect の確認コメント](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/30#issuecomment-7519365146) は c4baec4 の段階移植について Checkpoint 通過と後続実装への進行を認める。追加 P3 2件は Objects の完全移植と Support の対応 Test 補完（移植記録参照）。最終 Review / Merge 承認ではない。

### 確認済み方針

- 採用した coherent abstraction の公開 API・型契約は、現時点で未使用という理由だけでは削減しない。独立 Concept の見送り・業務 Scope 外の除外は別判断。Method 限定の context と理由付き局所 Lint 例外を維持。
- Create UseCase の本体・Output TravelPlan を固定元から移植し、Visit 依存だけ除外、DI を Ne に適応する。現行 Nu Error 分類を維持して接続する。例外の発生箇所・Concrete Error/code・狭い catch を比較するが Decorator の廃止を前提としない。Nu への Planned 記録は Principal Architect 側の改善候補。
- Home の分類に TravelPlanTemporalStatus.from(plan, today) を利用する方向を推奨。JST 基準日は呼び出し元、選別・sort・件数は用途側。ready は準備状態で Temporal とは別概念であり、廃止の製品判断は別途協議する。
- Command は React State + 独立 Completion Listener の初期案を検証する。個別 result/event と aggregate state の区別、reaction failure、clear、逆順、batching、reentry、Strict Mode、Unmount、複数 subscriber を確認する。External Store は具体的理由が得られた場合に再協議。

### HTTP Client の比較案（未決）

Nu 固定 SHA の app/support/Http/HttpApiClient.ts は Promise-based HttpApiTransport を注入し、Nuxt Reactive API / $fetch に直接依存しない。Request schema の parse output を送信し、transport / response schema failure を区別する。HttpApiClient 本体と HttpMethod / HttpErrors / 対応 Test の直接移植を優先的に調査する。Context は schema 選択と mapping、fetch adapter は status / JSON / trace の technical boundary を所有する。Nuxt 固有 factory は移植しない。既存 Ne の Query AbortSignal を public request から transport adapter まで維持する具体案を検証する。Command に Query cancellation を流用しない。汎用 HTTP Client の採用や API 変更はまだ確定していない。

実 Next/SWC の decorated method、201 / 422 / 503 / 異常応答、送信前拒否、cause / trace、内部診断非露出、POST→GET と JSON presence、既存 sample ID / visitNames と UUID v7 の整合を検証する。UUID の契約を緩めない。正式 UI Reference Handoff、実 HTTP / Browser 検証、固定 HEAD の独立最終 Review、Owner の Merge 判断は引き続き必要。

## 11. #30 統合後の実装再開

[Ne #30](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/30) は移植基盤として Merge 済み。再開時の main は [6243383](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/6243383ef3290aee1b123bfd1e7d64e20c845954)。元の計画を継続するが、#30 で完了した基盤を再設計しない。今回の branch は feature/travel-plan-create-execution。独立 Review 済みの #30 のコードは変更がなければ全面再 Review 不要。

### 完了済み

CQ Directory / QueryUseCase、CommandUseCase / ExecutionStatus、Domain / Form / Error / Schema / Mapper / Support と対応 runtime・型 Test、段階的移植の記録。固定 HEAD の独立 Review と CI（173 runtime tests）を通過。#30 の Merge は Create の製品機能完了を意味しない。

### 今回の実装順序

1. Home / PlanList の Named Execution Object 利用への整理（独立 Commit、挙動不変）。
2. React State による CommandExecution / Completion / Watcher と独立 runtime・型 Test。
3. Nu HttpApiClient の移植調査と AbortSignal / fetch adapter の適応。
4. Create UseCase / Repository / POST / Sample Persistence の接続、実際の decorated method を SWC で検証。
5. 任意帰着日、Summary / Fixture / Home / PlanCard / PlanList の整合。
6. 正式 Reference 移送後に Create UI / Feedback / Navigation / 全画面 Loading を統合。
7. 実 HTTP / Browser、既存挙動の回帰、固定 SHA の独立 Review、確立した恒久契約の文書化。

### Named Execution Object（確定方針）

UI Composition では planListUseCase → planListQuery、planCreateUseCase → planCreateCommand のように Domain-first の Named Object を所有し、data / error / flags / execute / refresh をその Object から参照する。Destructuring 一律禁止ではない。Render ごとの snapshot object の identity と安定した購読・operation の identity は別。Effect は実際に参照する property に依存し、Object 全体への機械的な依存・dependency の省略・不要な memoization / mutable ref / external store を導入しない。

### 正式 Reference Handoff の確認

再開時の Nu #135 は open、HEAD は従来の 09fd30f5ea9d3cee771962be005f40e563b00044。最新の独立 Review は f9145118024ece31bfc443ddc271e817f958b429 について条件付き受入（高さ180px以下の Toast Close の輪郭修正後の再確認が必要）。最終 Handoff の明示判定と移送 SHA の固定は確認できていない。暫定 Package は設計準備に利用し、正式移送は Principal Architect と調整する。Framework / HTTP の作業は先行可能。

### 継続する未決事項

§5〜8、§10 の案は引き続き実装・検証を通じて確定する。特に Completion 購読 identity / callback closure / reentry、UiError projection、HTTP transport の AbortSignal、既存 Summary の ID / region / visitNames、ready（Temporal と独立）、Navigation の失敗・中断回復を報告する。未決事項の確定と独立最終 Review を経た後、Merge は Owner の別途承認を必要とする。

### 11.1 CommandExecution 初期実装と React 固有の論点

今回の初期実装は useState の単一 Snapshot を維持し、内部を pendingInvocations: ReadonlySet<symbol> と outcome: CommandExecutionCompletion<Data> | undefined とした。公開 pendingCount は Set.size、data/error/status/flags は Snapshot から導出する。単純な +1/-1 は startTransition の低優先度開始更新が未 commit の間に通常優先度の完了更新を適用すると、別 Invocation の count を誤って減らし得るため、各 Invocation の ID を開始時に発行して同じ ID を完了時に削除する。Updater の外側で ID を発行し、Set を毎回 immutable に更新する。React の rebase にも対応する意図であり、Suspense / startTransition を使った実 React Test で確認する。React の未 commit 更新は公開 Snapshot に同期反映されない。この限界を隠すための ref による二重 State は持たない。Create の送信開始は通常の UI event、Navigation のみ Transition とする方針を検証する。すべての priority を跨いで厳密に現在の aggregate を観測する契約が必要なら External Store との比較材料にする。

- CommandExecutionCompletionType / CommandExecutionCompletion は Success/Failure の union。undefined/void 成功、原 Error、非 Error cause を維持。UseCase の同期 throw を Promise rejection に変換し、既に settlement した Promise と同じ非同期通知経路を通す。Watcher 内の再入 execute が発行中の fan-out に割り込まない。
- CommandExecutionCompletionSource は Mount の stable subscription identity だけを所有する。過去結果・pending 状態は保持しない。subscribeCompletion を低レベル公開境界とし、通常 UI は専用 Watcher Hook を利用。購読ごとの identity、発行開始時の購読集合、途中解除、途中追加、同期 throw / async rejection の診断を扱う。Reaction の完了を execute が await せず、Application Result へ変換しない。
- Watcher は useLayoutEffect で subscribe / cleanup、React 19.2 useEffectEvent を Effect 内の bridge で呼び、最新 committed Callback を使用する（[React documentation](https://react.dev/reference/react/useEffectEvent)）。購読の有効期間は setup から cleanup。Snapshot object 自体は依存対象にしない。onFailure は移植済み UiError.from で投影し、Execution.error / Invocation Completion の Error は保持。
- Mount scope で集約し、UseCase identity が変わっても進行中 Invocation を破棄しない。各 execute は呼出時の UseCase を保持。意図的な scope 変更は remount。Unmount で Watcher は解除されるが、開始済み Operation / Promise は完了する。既に開始した非同期 Reaction の cancellation は保証しない。
- tests/command-execution.test.mjs と tests/types/CommandExecution.typecheck.ts に、単一・並行・逆順・clear・Batching・void・Error identity/cause・最新 Closure・Strict Mode・複数購読・購読解除・Unmount・UseCase identity 変更・再入・Reaction failure・priority rebase・同期 throw の順序・Input/Output の型検証を追加。初期実装に対する検証は CI と独立 Review で確認し、実際の Create の利用経路で再評価する。External Store / TanStack Query は未導入。

### 11.2 HTTP Client 調査（次の接続段階）

固定 Nu の app/support/Http/HttpApiClient.ts / HttpMethod.ts / HttpErrors.ts を確認。Client の request/response generic と NoInfer、parse output の送信、transport failure / schema failure の区別は維持できると考える。HttpApiTransport は同ファイルの type であり、現在 options は body/method のみ。既存 Ne の TravelPlanHttpApi.list(signal?) は fetch 前・HTTP 後・JSON 後に throwIfAborted を実施し、cache:no-store と Query stale suppression に依存する。このため HttpApiRequestOptions と HttpApiTransport options に optional AbortSignal を同時に追加し、fetch adapter に伝播する案を優先検証する。Command には signal を追加しない。fetch adapter は method / body JSON / response.ok / JSON parse / traceId / no-store を担当し、自動再試行しない。HTTP 非成功と不正 JSON の分類・abort reason と cause の保持は実接続 Test で確認する。旧 GET の Summary DTO と canonical Create DTO の整合、Repository error translation の scope は別途検証。HttpApiClient の移植・接続自体は未実施。

### 11.3 Principal Architect 中間 Review 対応（2026-12-09）

[Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/31#issuecomment-7523099653) 対象 HEAD 9fc4796898789c7542344a634333ede1b591c359。Named Execution Object、React State / CompletionSource の分離、Invocation ID Set、Completion union、UiError projection は維持する。型負例は独立した非 Hook 型検証関数に移し、Readonly 契約と負例を保持する（グローバル Lint 変更なし）。

- Aggregate Pending: §11.1 の Set は他 Invocation を誤って削除しないが、未適用の開始更新まで表現するわけではない。A 開始 commit → B 開始を Transition に入れ、Suspense で保留 → A 完了 → B 開始の rebase も明示的に gate で保留 → gate 解放 → B 完了、の各 commit と Invocation Promise、通知、suspend 試行を検証する。Success/0 が実行中の B と共存し得ることを特性 Test で観測する。これは Nu の実時間 aggregate 契約の完全再現ではない。A（通常 UI Event から開始、Command 開始を Transition に入れない）を初期 Create の利用方針とし、B（適用済み Snapshot の範囲）/ C（External Store）を比較候補として区別する。A も全実行条件の厳密な同期状態を保証しない。連打抑止は製品 UI の独立した責務とし、実際の submit の検証を行う。二重 State、flushSync による補正、External Store の先行導入は行わない。
- Subscription Lifetime: Execution の Mount scope と Watcher の Layout Effect setup/cleanup は別。Suspense による既表示 subtree の非表示中も Operation / Completion Promise と表示 State の所有者は生存し得る。非表示中の Watcher に replay しない。実 React の fallback、cleanup/setup、stable subscription source、隠れた成功/失敗、外側の継続購読、再表示後の通知を独立 Test で確認する。必須 Toast / Navigation / Focus の Watcher は Create の構成で購読期間を確保し、実際の Suspense/Navigation を検証する。Replay Queue は導入しない。
- RegionOption.ts（Nu app/contexts/TravelPlanner/kernel/Place/presentation/view-models/RegionOption.ts）と readDestinationRegionQuery.ts（Nu app/ui/support/navigation/readDestinationRegionQuery.ts）は Create UI 着手時に固定 b6130c8 から元の意味境界を維持して直接移植する。RegionOption.matching の NFKC / trim / 小文字化 / カタカナ→ひらがな、名前・読み・コード部分一致、Domain 順、URL region の未知値・重複除外・順序維持を対応 Test とともに保持する。Next URL 表現は呼出側で適応する。Home Picker は Scope 外。正式 Reference Handoff は別判断。

この段階は Principal Architect と担当 Architect の設計確認を優先し、羊の独立 Review はまだ依頼しない。Draft を維持し、HTTP / UI 接続の先行実装は本論点の整理後とする。上記 Test の実行結果は CI で確認して別途報告する。

## #32 — Create UI 実装 Checkpoint（2026-12-09）

[Ne #32](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/32) は #31 統合後の main c542e0b から開始。正式 Handoff 済みの Nu #135 HEAD `09fd30f5ea9d3cee771962be005f40e563b00044` の Package 22 ファイルを `docs/ui-reference/plan-create/` へ原本のまま移送した。[原本 Commit 7ed577a](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/7ed577ab4372170aaff35f22a9ad96efb06efa49) の subtree は `f19b80f7257868f3583e743f05f8cd21bd556929` と一致。README の受入記録は別 Commit。過去節の Handoff 未完了の記述は当時の記録である。

- Route は URL の初期地域と HTTP Provider を構成し、PlanCreate が編集 scope を所有。PlanCreateDraft の form は TravelPlanContentForm、titleResolved と Highlight row key は UI 固有 metadata。Region Picker の検索語/候補/Focus は local interaction。Command と Navigation の状態から表示を導出し、同期 submit gate は再入防止だけを担う。
- Completion Watcher で成功/失敗通知と Focus / Navigation を開始する。保存成功後は再 POST を禁止し、Navigation 開始状態を通常 priority で設定して router.replace のみ Transition へ入れる。15 秒で Navigation recovery を表示して一覧への移動だけを再試行可能にする。期限は Router の cancel ではない。この数値・replace・回復 UI は初期実装案であり Principal Architect の確認対象。
- BlockingLoadingDialog は native dialog.showModal と scroll lock を使用し既存 LoadingIndicator を再利用。Query の LoadingRegion と別責務。既存 reduced-motion 対応を維持し、Highlight の通常 Enter は native form の意味を維持。これらの製品上の差分も確認対象。Client-side gate は server 冪等性の保証ではない。

### 実測と回帰検証

[固定 HEAD c35b183](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/c35b18304b3c2bb0b018671542df5333a1a6ea81) の [CI 48301489421](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48301489421) で Lint / Typecheck / 256 runtime tests / Build が成功。実 Next dev と build/start の loopback 環境で、Chrome が通常 Create Route を操作した。両環境の log: `NE_CREATE_BROWSER ... prefill, picker, dates, validity, 422+trace+focus, 201+GET, duplicate guard, native modal, short and narrow layout, route gap: passed`。初回の診断失敗は CDP の DOM object serialization によるもので boolean に修正し再実行した。

診断は有効な Client 入力から実 API の 422 を発生させ、trace / safe message / 値保持 / Focus を確認し、その後の実 POST 201 と一覧 GET を検証する。保存応答・一覧 GET を制御し、二重送信、Modal 中の Tab/Escape/Header 操作、scroll lock、Route 切替前の block 継続と切替後の Query loading を観測した。1440×1000、390×844、320×844、390×180、390×145 の viewport 条件を使用。画素一致や実機 touch の検証ではない。

[固定診断 source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/c35b18304b3c2bb0b018671542df5333a1a6ea81/scripts/diagnostics/plan-create-browser-probe.mjs) と [test entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/c35b18304b3c2bb0b018671542df5333a1a6ea81/tests/plan-create-browser-probe.test.mjs) に再現手順を保持し、診断用の一時ファイルは作業 branch から除去する。通常 test には Draft / Picker / import boundary の回帰検証を残す。Workflow、公開 route、production データには診断を追加しない。

未検証: Navigation recovery の実ブラウザでの遅延・失敗経路、OS IME、実機 touch/pen、Safari/Firefox、screen reader、Toast の極短高を含む全 Visual 比較、サーバー冪等性。今回は実装者による Checkpoint であり、Principal Architect 確認、固定 HEAD の羊による独立 Review、Owner Merge 承認は別途必要。Draft 維持、Merge/公開 deployment なし。

### Principal Architect Review と残件対応（2026-12-09）

[中間 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/32#issuecomment-7553289728) で PlanCreateDraft / Command / Watcher / NavigationPhase / router.replace / 暫定15秒 / Highlight native Enter 等の設計は受入方向。Owner 確認済みの DESIGN.md [114bc54](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/114bc54fbb3184a2aa9c97bd35b6e38de413928f) を共通 UI 再利用の方針とする。設計上の新問題がなければ Principal の再 Review を追加 gate にせず、羊の独立最終 Review へ進む。

- Highlight Component Test 5件: Keyboard 削除の次→前→追加 Focus、行 identity / 値、Pointer 削除、別操作・保存・離脱での旧 Focus intent の抑止。[604fe43](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/604fe43cf84d9453674dd813488a6cc8fb99afff) の通常 CI 261件成功。
- [固定診断 HEAD 3afd5ef](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/3afd5ef41f6bf73f223c4cd51d3c0f096f1fde8b) の [CI 48320045472](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48320045472) で Lint / Typecheck / 262 runtime tests (fail 0) / Build、[CodeQL](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/runs/148360178366) 成功。Chrome production / development の両方で `NE_CREATE_TOAST` / `NE_CREATE_TOUCH` / `NE_CREATE_RECOVERY` (late commit without retry; retry and late commit) / `NE_CREATE_BROWSER` が成功した。
- 実 POST201 後の一覧 Route fetch を保留。全画面抑止→有限待機→Recovery の説明と Focus、編集・再 POST 禁止、通知1件、Navigation retry、遅延 Route commit、scroll lock cleanup、遷移先 GET を保留した独立 Query Loading を確認。Router cancel を意味しない。独立した通信障害・Router exception の全経路を再現したという意味ではない。
- Chrome Touch emulation による実 scroll / cancel / tap を確認。Error Toast の自動消去なし・Keyboard Close・Focus 復帰、Success 自動消去、1440×1000 / 390×844 / 390×180 / 390×145 で Close の outline / offset / 44px 以上の領域 / stack 内収容 / padding / 幅を測定。画素比較や実機 Touch/Pen/OS IME/Screen Reader/Safari/Firefox の証明ではない。Success の hover/window focus loss pause の独立試験は未実施。
- 診断の初回失敗は幅判定で scrollbar の clientWidth を考慮しなかったこと、次の失敗は CDP Enter に text / unmodifiedText がなく native click が発生しなかったこと。診断を修正して再検証した。製品コードの変更なし。固定診断 [source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/3afd5ef41f6bf73f223c4cd51d3c0f096f1fde8b/scripts/diagnostics/plan-create-browser-probe.mjs) / [test entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/3afd5ef41f6bf73f223c4cd51d3c0f096f1fde8b/tests/plan-create-browser-probe.test.mjs) を証拠として残し、一時診断を除去。
- 恒久 Test は実 PlanCreate / Form / UseCase / Command / Watcher を controlled Repository と test-only Router / Toast boundary に接続し、同期 submit gate、failure 後の保持・再送、success 後の再 POST 禁止、Navigation-only retry と timer cleanup を検証する。実 Browser の挙動をこの Component Test だけで保証しない。

独立最終 Review と Owner Merge 承認は未実施。公開 Demo の匿名書込み許可は別判断。

### 羊の独立 Review と P2 対応（2026-12-10）

[独立 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/32#pullrequestreview-6262130385) の製品 P2 2件に対応した。
- [716482b](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/716482b6f8e21495bd8b39cd7025c8ae5c70aebd): Native Date Input の連続編集時には片側の値だけを更新し、Focus 離脱・submit で明示的に日付整列する。Form を唯一の入力値の正本とし、確定後の validity で保存可否を導出する。送信時にも確定した Form を使用する。既存 orderDates / Application / Command 契約は変更しない。恒久の Draft / Component 回帰 Test を追加。
- [32e837e](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/32e837ed90c8036c354871005d98410730851df3): active region option を scrollIntoView で内部リストと外側 viewport の両方に開示し、既存 Sticky Header scroll-padding を利用する。combobox Focus は維持。
- [Focused Re-review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/32#pullrequestreview-6262576861) で羊は macOS Chrome 159 の Production 実操作により製品 P2 2件の解消を確認。残件は一時診断の通常高での不成立な位置前提のみ。通常高では自然配置、短高だけ画面下端へ寄せる。日付診断前は hydration 確認用の Picker を Escape で閉じる。診断のみ修正した固定 HEAD [a2f5d67](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/commit/a2f5d670a52bb9070dd80f377034ceae97f5f34d) の [CI 48329394789](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/actions/runs/48329394789) は Lint / Typecheck / 265 runtime tests (fail 0 / skip 0) / Build 成功。
- 固定診断の Production / Development 両 mode で `NE_CREATE_PICKER_VIEWPORT` 3条件 (390×390 ↓北海道 / ↑沖縄、390×844 ↑沖縄) の全行可視性、hit test、combobox Focus、Enter 確定、および `NE_CREATE_DATE_COMMIT` 2経路 (月 segment の実 ArrowDown 2回、blur 後 submit / blur なし requestSubmit、実 POST201、DTO 2027-03-10〜2027-04-20) 成功。診断 source と entry は [固定 source](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/a2f5d670a52bb9070dd80f377034ceae97f5f34d/scripts/diagnostics/plan-create-browser-probe.mjs) / [固定 entry](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/blob/a2f5d670a52bb9070dd80f377034ceae97f5f34d/tests/plan-create-browser-probe.test.mjs) に保持し、一時ファイルを除去する。通常 Test は維持する。
- 既存の実機・OS・他 browser 等の未検証範囲は維持。羊が独立確認した Success Toast の hover pause は前回独立 Review の証拠による。最終 HEAD の通常 CI と羊の最終確認を別途必要とする。Draft 維持、Merge / Deployment なし。
