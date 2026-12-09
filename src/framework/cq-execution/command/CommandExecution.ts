import type { ExecutionStatus } from '../shared/ExecutionStatus'
import type {
  CommandExecutionCompletion,
  CommandExecutionCompletionListener,
} from './CommandExecutionCompletion'

/**
 * CommandUseCase を UI の React State に適応した、Render 時点の Snapshot と操作。
 *
 * data / error は最後に完了した Invocation の結果。pendingCount / status は
 * 未完了 Invocation を含む集約状態であり、両者は同じ Invocation の状態とは限らない。
 * 開始時は既存結果を保持し、clear は結果のみを消去する。
 * Snapshot の参照 Identity や execute 直後の同期更新を保証しない。
 * pendingCount/status は当該 Render に適用済みの State 更新に基づく。
 * Update Priority の異なる開始更新が未適用の場合、実時間の未完了件数とは異なり得る。
 * 初期実装では通常の UI Event から execute を開始し、Transition に入れない。
 */
export interface CommandExecution<Data, Inputs extends unknown[]> {

  readonly data: Data | undefined
  readonly error: Error | undefined
  readonly status: ExecutionStatus
  readonly pendingCount: number

  readonly isIdle: boolean
  readonly isPending: boolean
  readonly isSuccess: boolean
  readonly isError: boolean

  /** 呼び出しごとに独立した Operation を開始し、その Invocation の結果を返す。 */
  execute(...inputs: Inputs): Promise<CommandExecutionCompletion<Data>>

  /** 表示結果の reset。未完了の Operation・件数・Completion を取り消さない。 */
  clear(): void

  /**
   * Completion の低レベル購読境界。通常の UI は useCommandExecutionWatcher を利用する。
   * Mount 内で安定した操作 Identity を持ち、過去の Completion は replay しない。
   * 戻り値で当該購読を解除する。開始済みの Reaction の cancellation ではない。
   */
  readonly subscribeCompletion:
      (listener: CommandExecutionCompletionListener<Data>) => () => void
}
