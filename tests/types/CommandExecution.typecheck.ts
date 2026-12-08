import type { CommandUseCase } from '@/framework/cq-execution/usecases/CommandUseCase'
import type { CommandExecution } from '@/framework/cq-execution/command/CommandExecution'
import { CommandExecutionCompletionType } from '@/framework/cq-execution/command/CommandExecutionCompletion'
import { useCommandExecution } from '@/framework/cq-execution/command/useCommandExecution'
import { useCommandExecutionWatcher } from '@/framework/cq-execution/command/useCommandExecutionWatcher'
import type { UiError } from '@/framework/error/UiError'

export function useCommandContractTypecheck(
    useCase: CommandUseCase<[title: string, count: number], { id: string }>,
    voidUseCase: CommandUseCase<[], void>,
) {
  const command = useCommandExecution(useCase)
  const voidCommand = useCommandExecution(voidUseCase)
  const checked: CommandExecution<{ id: string }, [string, number]> = command
  void checked

  useCommandExecutionWatcher(command, {
    onSuccess: created => {
      const id: string = created.id
      void id
    },
    onFailure: error => {
      const failure: UiError = error
      void failure
    },
  })
  useCommandExecutionWatcher(voidCommand, {
    onSuccess: value => {
      const result: void = value
      void result
    },
  })

  async function verify() {
    const result = await command.execute('title', 1)
    if (result.type === CommandExecutionCompletionType.Success) {
      const id: string = result.data.id
      void id
      // @ts-expect-error success は error を持たない。
      void result.error
    }
    else {
      const error: Error = result.error
      void error
      // @ts-expect-error failure は data を持たない。
      void result.data
    }
    // @ts-expect-error Input tuple の必須引数を省略できない。
    await command.execute('title')
    // @ts-expect-error Input の型を維持する。
    await command.execute('title', '1')
    // @ts-expect-error Input なしの UseCase に引数を渡せない。
    await voidCommand.execute('title')
    const empty = await voidCommand.execute()
    if (empty.type === CommandExecutionCompletionType.Success) {
      const value: void = empty.data
      void value
    }
  }

  return verify
}

/** Hook の実行を伴わない純粋な型検証。実際に呼び出さない。 */
export function verifyCommandReadonly<Data, Inputs extends unknown[]>(
    command: CommandExecution<Data, Inputs>,
): void {
  // @ts-expect-error 表示 snapshot は利用側から書き換えられない。
  command.pendingCount = 2
}
