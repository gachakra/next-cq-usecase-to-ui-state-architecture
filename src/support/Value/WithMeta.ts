/**
 * Data と、同じ値に対応する Meta を保持する汎用 Value Contract。
 * Meta の意味は利用側が所有する。readonly は deep freeze を意味しない。
 * HTTP / Error の処理や変換 operation はこの型の責務ではない。
 */
export type WithMeta<Data, Meta> = {
  readonly data: Data
  readonly meta: Meta
}
