/** 個々の Command Invocation の完了種別。Execution 全体の status とは異なる。 */
export const CommandExecutionCompletionType = {
  Success: 'success',
  Failure: 'failure',
} as const

export type CommandExecutionCompletionType =
    typeof CommandExecutionCompletionType[keyof typeof CommandExecutionCompletionType]

/**
 * Invocation 固有の確定結果。undefined / void の成功も Failure と区別できる。
 * Error は Application Operation が throw した instance を保持する。
 */
export type CommandExecutionCompletion<Data> =
    | {
      readonly type: typeof CommandExecutionCompletionType.Success
      readonly data: Data
    }
    | {
      readonly type: typeof CommandExecutionCompletionType.Failure
      readonly error: Error
    }

/** 非同期 Reaction の完了は Application Operation の完了条件に含めない。 */
export type CommandExecutionCompletionListener<Data> =
    (completion: CommandExecutionCompletion<Data>) => void | Promise<void>
