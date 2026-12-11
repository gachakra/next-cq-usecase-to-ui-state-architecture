/**
 * 画面が購読する取得状態。再取得中は直前の Data または Error を保持する。
 */
export interface QueryExecution<Data> {
  /**
   * 取得元に対応する Execution Scope の Identity。Refresh では維持し、
   * 取得元の切替（A → B → A を含む）や実 remount では新しくなる。
   * Domain ID / Cache key ではなく、UI Reaction の有効範囲を識別する。
   */
  readonly scopeId: symbol

  /**
   * 現在保持する受理済み Outcome の Identity。初回取得前・Scope 切替では undefined。
   * Pending 中は保持 Outcome とともに維持し、新しい成功・失敗で変わる。
   * Data / Error の参照や時刻とは独立した Snapshot Identity であり、
   * 全 Invocation の Completion Event や未 commit の結果を通知する契約ではない。
   */
  readonly outcomeId: symbol | undefined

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
   * 確定した失敗の outcomeId を公開する。Pending 中は undefined となり、保持された Error を
   * 新規失敗として観測しない。useQueryWatcher は commit された ID を観測する。
   */
  readonly failureId: symbol | undefined

  refresh(): boolean
}
