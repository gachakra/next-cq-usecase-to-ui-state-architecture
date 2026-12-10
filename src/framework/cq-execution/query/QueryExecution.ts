/**
 * 画面が購読する取得状態。再取得中は直前の Data または Error を保持する。
 */
export interface QueryExecution<Data> {
  readonly data: Data | undefined
  readonly error: Error | undefined
  readonly isPending: boolean
  readonly isSuccess: boolean
  readonly isError: boolean

  /**
   * Data に対応する取得完了時刻。
   */
  readonly completedAt: number | undefined

  /**
   * 受理された失敗を識別する。Pending 中は undefined となり、保持された Error を
   * 新規失敗として観測しない。useQueryWatcher は commit された ID を観測する。
   */
  readonly failureId: symbol | undefined

  refresh(): boolean
}
