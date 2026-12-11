# HTTP Response Mapping Traceability — Design proposal

> Status: Proposal / design discussion only. No public contract change approved. #36 の Schema Failure 修正は統合済み。Mapper / Domain reconstruction failure は別課題。

## 確定した事実

固定比較元 main `1384bb647f11638ad5791d4893a741f50814002c`。[#36](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36) / [Architecture Evolution](../architecture-evolution/http-response-traceability.md) / [独立最終 Review](https://github.com/gachakra/next-cq-usecase-to-ui-state-architecture/pull/36#pullrequestreview-6303572992)。

実 loopback HTTP の正常な他項目を持つ HTTP 200 response に title: "   " と有効な x-trace-id を含めると、Response Schema は成功し、TravelPlanMapper.toDomain 内の TravelPlanTitle.parse は RangeError となる。InvalidResponse / InvalidData と安全な UI message は保持されるが traceId は undefined。独立 Reviewer も確認済み。現在の特性 Test は制約の記録であり、望ましい恒久契約ではない。

現行 request() は schema.output / unknown body のみを返し、transport 内の metadata は検証後に破棄する。Transport / Schema / Mapping / Domain reconstruction は独立した責務。

## 比較対象（未採用）

1. HttpApiResponse<Data> 等の明示的な validated DTO + metadata Value Contract を request() の戻り値とする。全 Caller の変更範囲、単純 body-only Operation の ergonomics、DTO 型推論を評価。
2. metadata を必要とする Caller 用の別 API / overload。既存契約を維持できるが二つの経路の意味・実装重複、利用の見落としを評価。
3. response mapping callback 等で validation 後の限定的な mapping scope を指定する。Context が Mapper を選び、technical Support が Domain に依存しないこと、callback 例外の意味分類、同期 / 非同期の範囲、abort の ownership を評価。
4. より自然な小さな代替案があれば具体例・比較とともに提示する。

現行の Body + traceId の Transport Response は維持。全 Header / native Response、共有 lastResponse / lastTraceId、Domain Entity への metadata injection、original Error の書換え、すべての Domain invariant の Schema への移動を既定解としない。

## 設計・検証論点

- traceId と original cause を同一 response に相関させ、Context Infrastructure 内の再構成失敗まで保持する。Mapping 由来の failure と transport / schema / request / programming failure を機械的に同じ分類にしない。
- 技術的 wrapper を追加する場合、既存 Concrete RepositoryError が意味を正しく変換できる方法を比較する。native RangeError / TypeError の分類をさらに広げない。original Error instance へ遡れること。
- Domain / UseCase / UI の正常 output に transport metadata を混ぜない。Schema input/output、transform、schema 未指定、並行 request、欠落 trace、abort reason を保持する。
- Command の HTTP 2xx 後の validation / reconstruction failure は Server の未保存を保証しない。自動 Retry、再 POST/PUT、Command Completion の変更を行わない。
- 既存 Find の実 HTTP 特性 Test を根拠に、Create 等への影響、複数 Context / Operation を想定した契約の簡潔さ、Caller migration cost を比較する。採用時に初めて必要な恒久 test / architecture evolution / 正式契約を更新する。

## 進行

Ne Architect の設計比較と Principal Architect / Owner の合意を先に行う。必要に応じて隔離した小規模実験を行い、未採用案を製品実装へ混入させない。PlanEdit の UI Handoff / 実装の必須前提とはしない。実装を進める場合の順序・範囲は別途合意。羊の独立 Review と Owner 判断まで Draft。
