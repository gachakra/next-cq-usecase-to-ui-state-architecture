/**
 * Data と、同じ値に対応する付随情報 Meta を関連付ける Envelope の Value Contract。
 * HTTP に依存しない構造的 Concept であり、Meta の具体的な意味と所有は利用側に残す。
 * readonly は deep freeze を意味しない。
 * HTTP / Error の処理や変換 operation はこの型の責務ではない。
 */
export type WithMeta<Data, Meta> = {
  readonly data: Data
  readonly meta: Meta
}
