'use client'

import { useEffectEvent, useLayoutEffect } from 'react'
import { UiError } from '@/framework/error/UiError'
import type { CommandExecution } from './CommandExecution'
import {
  CommandExecutionCompletionType,
  type CommandExecutionCompletion,
} from './CommandExecutionCompletion'

export interface CommandExecutionWatcherOptions<Data> {
  readonly onSuccess?: (data: Data) => void | Promise<void>
  readonly onFailure?: (error: UiError) => void | Promise<void>
}

/**
 * Invocation-specific Completion を命令的 UI Reaction に接続する。
 * 最新の committed Callback を Effect Event から読む。表示用 Snapshot の更新や
 * Object Identity の変化では購読を再作成しない。
 * Layout Effect の setup から cleanup までの Completion だけを受信し、replay しない。
 * Mount Lifetime と購読期間は異なる。Suspense が表示済み subtree を隠す際にも
 * cleanup が行われ得るため、非表示期間の Completion は受信しない。
 * 再表示時は再購読するが過去の結果は再通知しない。Operation 自体は取り消さない。
 * 必須 Reaction を担う Watcher は利用側で必要な購読期間を確保すること。
 *
 * Failure の UI projection はここで行い、Execution の Error / Result は変更しない。
 * Callback 内の同期 throw / Promise rejection は通知源で診断する。
 * Command の完了と React State の Commit は別であり、Callback は渡された値を使う。
 */
export function useCommandExecutionWatcher<Data, Inputs extends unknown[]>(
    command: CommandExecution<Data, Inputs>,
    options: CommandExecutionWatcherOptions<Data>,
): void {

  const onCompletion = useEffectEvent((completion: CommandExecutionCompletion<Data>) => {
    if (completion.type === CommandExecutionCompletionType.Success) {
      return options.onSuccess?.(completion.data)
    }

    return options.onFailure?.(UiError.from(completion.error))
  })

  const { subscribeCompletion } = command
  useLayoutEffect(() => {
    return subscribeCompletion(completion => onCompletion(completion))
  }, [subscribeCompletion])
}
