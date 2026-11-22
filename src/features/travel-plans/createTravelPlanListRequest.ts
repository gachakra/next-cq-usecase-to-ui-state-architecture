import type { TravelPlanSummary } from './TravelPlanSummary'
import type { TravelPlanListQuery } from './useTravelPlanListUseCase'

type TravelPlanListCompletion =
    | { kind: 'loaded'; plans: readonly TravelPlanSummary[]; completedAt: number }
    | { kind: 'failed'; error: unknown }

export type TravelPlanListRequestState =
    | { kind: 'unavailable' | 'loading' }
    | { kind: 'refreshing'; plans: readonly TravelPlanSummary[] }
    | TravelPlanListCompletion

export function startTravelPlanListRefresh(state: TravelPlanListRequestState): TravelPlanListRequestState {
  return { kind: 'refreshing', plans: state.kind === 'loaded' ? state.plans : [] }
}

/**
 * 一つの画面で同時に一件だけ開始し、取消済みのリクエストは完了を通知しない。
 */
export function createTravelPlanListRequest() {
  let activeRequest: AbortController | null = null

  async function complete(
      request: AbortController,
      query: TravelPlanListQuery,
      onCompletion: (completion: TravelPlanListCompletion) => void,
  ) {
    // Strict Mode の再セットアップ前に取り消された初回取得は、通信も開始しない。
    await Promise.resolve()
    if (activeRequest !== request) {
      return
    }

    let completion: TravelPlanListCompletion
    try {
      const plans = await query.execute({ signal: request.signal })
      completion = { kind: 'loaded', plans, completedAt: Date.now() }
    }
    catch (error) {
      completion = { kind: 'failed', error }
    }

    if (activeRequest !== request) {
      return
    }
    activeRequest = null
    onCompletion(completion)
  }

  function start(query: TravelPlanListQuery, onCompletion: (completion: TravelPlanListCompletion) => void) {
    if (activeRequest) {
      return false
    }

    const request = new AbortController()
    activeRequest = request
    void complete(request, query, onCompletion)
    return true
  }

  function abort() {
    const request = activeRequest
    activeRequest = null
    request?.abort()
  }

  return { start, abort }
}
