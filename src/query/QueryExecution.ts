import type { QueryInvocationOptions } from './QueryInvocationOptions'

export interface QueryOperation<Data> {
  execute(options?: QueryInvocationOptions): Promise<Data>
}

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
   * 確定した失敗を画面の副作用で一件ずつ識別する。
   */
  readonly failureId: symbol | undefined

  refresh(): boolean
}
