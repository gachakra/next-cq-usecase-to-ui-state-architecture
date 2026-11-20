'use client'

import { useCallback, useRef } from 'react'
import { PlanList, type PlanListItem } from './plan-list'

type PreviewScenario = 'normal' | 'empty' | 'error' | 'refresh-error'

export function PlanListPreview({
  scenario,
  plans,
}: {
  scenario: PreviewScenario
  plans: readonly PlanListItem[]
}) {
  const completedRequests = useRef(0)
  const loadPlans = useCallback(async (signal: AbortSignal) => {
    await new Promise<void>((resolve, reject) => {
      signal.throwIfAborted()
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', cancel)
        resolve()
      }, 900)

      function cancel() {
        clearTimeout(timer)
        reject(signal.reason)
      }

      signal.addEventListener('abort', cancel, { once: true })
    })

    signal.throwIfAborted()
    const request = ++completedRequests.current
    if (scenario === 'empty') return []

    const failsInitially = scenario === 'error' && request === 1
    const failsOnRefresh = scenario === 'refresh-error' && (request === 2 || request === 3)
    if (failsInitially || failsOnRefresh) throw new Error('Simulated preview failure')

    return plans
  }, [plans, scenario])

  return <PlanList loadPlans={loadPlans} currentHref={`/travel-plans?preview=${scenario}`} />
}
