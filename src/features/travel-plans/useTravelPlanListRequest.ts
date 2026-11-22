'use client'

import { useCallback, useEffect, useState } from 'react'
import { createTravelPlanListRequest, startTravelPlanListRefresh, type TravelPlanListRequestState } from './createTravelPlanListRequest'
import type { TravelPlanListQuery } from './useTravelPlanListUseCase'

function initialSnapshot(query: TravelPlanListQuery | null): {
  query: TravelPlanListQuery | null
  state: TravelPlanListRequestState
} {
  return { query, state: { kind: query === null ? 'unavailable' : 'loading' } }
}

/**
 * 取得元ごとの初回状態を描画し、取得結果と手動更新の状態を保持する。
 */
export function useTravelPlanListRequest(query: TravelPlanListQuery | null) {
  const [request] = useState(createTravelPlanListRequest)
  const [snapshot, setSnapshot] = useState(() => initialSnapshot(query))

  if (snapshot.query !== query) {
    setSnapshot(initialSnapshot(query))
  }

  const load = useCallback(() => {
    if (query === null) {
      return false
    }

    return request.start(query, (state) => {
      setSnapshot((current) => current.query === query ? { query, state } : current)
    })
  }, [query, request])

  useEffect(() => {
    load()
    return request.abort
  }, [load, request])

  function refresh() {
    if (!load()) {
      return false
    }
    setSnapshot((current) => ({ query, state: startTravelPlanListRefresh(current.state) }))
    return true
  }

  return { state: snapshot.state, refresh }
}
