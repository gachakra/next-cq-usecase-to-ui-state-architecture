'use client'

import { useCallback, useEffect, useState } from 'react'
import { createTravelPlanListRequest, startTravelPlanListRefresh, type TravelPlanListRequestState } from './createTravelPlanListRequest'
import type { TravelPlanListReader } from './travelPlanListRead'

function initialSnapshot(readPlans: TravelPlanListReader | null): {
  readPlans: TravelPlanListReader | null
  state: TravelPlanListRequestState
} {
  return { readPlans, state: { kind: readPlans === null ? 'unavailable' : 'loading' } }
}

/**
 * 取得元ごとの初回状態を描画し、取得結果と手動更新の状態を保持する。
 */
export function useTravelPlanListRequest(readPlans: TravelPlanListReader | null) {
  const [request] = useState(createTravelPlanListRequest)
  const [snapshot, setSnapshot] = useState(() => initialSnapshot(readPlans))

  if (snapshot.readPlans !== readPlans) {
    setSnapshot(initialSnapshot(readPlans))
  }

  const load = useCallback(() => {
    if (readPlans === null) {
      return false
    }

    return request.start(readPlans, (state) => {
      setSnapshot((current) => current.readPlans === readPlans ? { readPlans, state } : current)
    })
  }, [readPlans, request])

  useEffect(() => {
    load()
    return request.abort
  }, [load, request])

  function refresh() {
    if (!load()) {
      return false
    }
    setSnapshot((current) => ({ readPlans, state: startTravelPlanListRefresh(current.state) }))
    return true
  }

  return { state: snapshot.state, refresh }
}
