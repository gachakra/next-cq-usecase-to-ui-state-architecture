import type {
  CommandExecutionCompletion,
  CommandExecutionCompletionListener,
} from './CommandExecutionCompletion'

/**
 * Mount に属する Completion 通知源。表示 State や過去の結果は保持しない。
 * Subscription ごとに独立した Identity を持つため、同じ関数の複数登録も独立する。
 * 通知開始時の購読を対象とし、途中で解除された購読は呼び出さない。
 */
export class CommandExecutionCompletionSource<Data> {

  readonly #subscriptions = new Set<{
    readonly listener: CommandExecutionCompletionListener<Data>
  }>()

  readonly subscribe = (listener: CommandExecutionCompletionListener<Data>): (() => void) => {
    const subscription = { listener }
    this.#subscriptions.add(subscription)
    return () => {
      this.#subscriptions.delete(subscription)
    }
  }

  publish(completion: CommandExecutionCompletion<Data>): void {
    for (const subscription of [...this.#subscriptions]) {
      if (!this.#subscriptions.has(subscription)) {
        continue
      }

      try {
        void Promise.resolve(subscription.listener(completion)).catch(reportReactionFailure)
      }
      catch (error) {
        reportReactionFailure(error)
      }
    }
  }
}

/** Reaction 自身の失敗を診断する。完了済みの Operation の結果は変更しない。 */
function reportReactionFailure(error: unknown): void {
  console.error('Command completion reaction failed.', error)
}
