'use client'

import { useState } from 'react'
import type { CommandUseCase } from '../usecases/CommandUseCase'
import { ExecutionStatus } from '../shared/ExecutionStatus'
import type { CommandExecution } from './CommandExecution'
import {
  CommandExecutionCompletionType,
  type CommandExecutionCompletion,
} from './CommandExecutionCompletion'
import { CommandExecutionCompletionSource } from './CommandExecutionCompletionSource'

interface CommandSnapshot<Data> {
  readonly pendingInvocations: ReadonlySet<symbol>
  readonly outcome: CommandExecutionCompletion<Data> | undefined
}

/**
 * 表示状態は React State の単一 Snapshot が所有する。Completion は Render と独立した
 * 通知源に発行するため、Batching で中間 Render が省略されても各 Invocation を観測できる。
 *
 * Execution の集約範囲は Hook の Mount。各 execute は呼出時の UseCase を捕捉し、
 * UseCase 変更や後発 Invocation によって進行中の処理を破棄しない。
 * Mount 終了後も開始済み Operation とその Promise は完了する。Watcher の購読は
 * Layout Effect の有効期間に限られ、Suspense の非表示でも解除され得る。
 * 開始更新を Transition に入れない通常の UI Event で利用することを初期方針とする。
 * React の未適用更新は Snapshot に現れないため、異なる Update Priority を跨ぐ
 * 実時間の aggregate pending は保証しない。Invocation Result の契約は独立して維持する。
 * 古い Mount の handle から新規操作を開始することは利用契約に含めない。
 */
export function useCommandExecution<Data, Inputs extends unknown[]>(
    useCase: CommandUseCase<Inputs, Data>,
): CommandExecution<Data, Inputs> {

  const [snapshot, setSnapshot] = useState<CommandSnapshot<Data>>({
    pendingInvocations: new Set<symbol>(),
    outcome:            undefined,
  })
  const [completionSource] = useState(() => new CommandExecutionCompletionSource<Data>())

  async function execute(...inputs: Inputs): Promise<CommandExecutionCompletion<Data>> {
    const invocation = Symbol()
    setSnapshot(current => ({
      ...current,
      pendingInvocations: new Set(current.pendingInvocations).add(invocation),
    }))

    // 同期 throw も Promise の結果に統一する。Watcher 内からの再入 execute が
    // 現在の Completion の fan-out に割り込むことを防ぐ。
    const completion = await invoke(useCase, inputs)

    setSnapshot(current => {
      // React の優先度により開始更新がまだ適用されていない場合でも、
      // 別 Invocation の件数を減らさない。rebase 後も同じ ID を削除する。
      const pendingInvocations = new Set(current.pendingInvocations)
      pendingInvocations.delete(invocation)
      return { pendingInvocations, outcome: completion }
    })
    // Updater は純粋に保つ。Callback の failure を UseCase の catch に含めない。
    completionSource.publish(completion)
    return completion
  }

  function clear(): void {
    setSnapshot(current => ({
      ...current,
      outcome: undefined,
    }))
  }

  const { pendingInvocations, outcome } = snapshot
  const pendingCount = pendingInvocations.size
  const status = pendingCount > 0
      ? ExecutionStatus.Pending
      : outcome === undefined
          ? ExecutionStatus.Idle
          : outcome.type === CommandExecutionCompletionType.Success
              ? ExecutionStatus.Success
              : ExecutionStatus.Error

  return {
    data:                outcome?.type === CommandExecutionCompletionType.Success ? outcome.data : undefined,
    error:               outcome?.type === CommandExecutionCompletionType.Failure ? outcome.error : undefined,
    status,
    pendingCount,
    isIdle:              status === ExecutionStatus.Idle,
    isPending:           status === ExecutionStatus.Pending,
    isSuccess:           status === ExecutionStatus.Success,
    isError:             status === ExecutionStatus.Error,
    execute,
    clear,
    subscribeCompletion: completionSource.subscribe,
  }
}

/** Application Operation の結果だけを discriminated union へ変換する。 */
function invoke<Data, Inputs extends unknown[]>(
    useCase: CommandUseCase<Inputs, Data>,
    inputs: Inputs,
): Promise<CommandExecutionCompletion<Data>> {
  let promise: Promise<Data>
  try {
    promise = Promise.resolve(useCase.execute(...inputs))
  }
  catch (caught) {
    promise = Promise.reject(caught)
  }

  // 同期 throw と Promise の settlement を同じ非同期通知経路に揃える。
  return promise.then<CommandExecutionCompletion<Data>, CommandExecutionCompletion<Data>>(
      data => ({ type: CommandExecutionCompletionType.Success, data }),
      caught => ({
        type:  CommandExecutionCompletionType.Failure,
        error: caught instanceof Error
            ? caught
            : new Error('コマンドの実行に失敗しました。', { cause: caught }),
      }),
  )
}
