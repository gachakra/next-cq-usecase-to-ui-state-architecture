import type { TravelPlanRepository } from '../../domain/repositories/TravelPlanRepository'
import type { TravelPlanSummary } from '../../domain/TravelPlanSummary'

const endpoint = '/api/travel-plans'
const calendarDate = /^\d{4}-\d{2}-\d{2}$/

export class TravelPlanHttpApi implements TravelPlanRepository {

  readonly #fetchPlans: typeof fetch

  constructor(fetchPlans: typeof fetch = fetch) {
    this.#fetchPlans = fetchPlans
  }

  async list(signal?: AbortSignal): Promise<readonly TravelPlanSummary[]> {
    signal?.throwIfAborted()
    const fetchPlans = this.#fetchPlans
    const response = await fetchPlans(endpoint, { cache: 'no-store', signal })
    signal?.throwIfAborted()

    if (!response.ok) {
      throw new Error(`Travel plan list returned HTTP ${response.status}`)
    }

    const body: unknown = await response.json()
    signal?.throwIfAborted()

    if (!Array.isArray(body)) {
      throw invalidResponse()
    }

    return body.map(projectTravelPlan)
  }
}

// 開発用 API の応答から、一覧に必要な値だけを取り出す。
function projectTravelPlan(item: unknown): TravelPlanSummary {
  if (typeof item !== 'object' || item === null) {
    throw invalidResponse()
  }

  const { id, title, ready, startDate, endDate, regions, visitNames } = item as Record<string, unknown>
  if (typeof id !== 'string'
      || typeof title !== 'string'
      || typeof ready !== 'boolean'
      || !isCalendarDate(startDate)
      || !isCalendarDate(endDate)
      || !isStringArray(regions)
      || !isStringArray(visitNames)) {
    throw invalidResponse()
  }

  return { id, title, ready, startDate, endDate, regions, visitNames }
}

function isCalendarDate(value: unknown): value is string {
  return typeof value === 'string' && calendarDate.test(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function invalidResponse() {
  return new TypeError(`Invalid travel plan list response from ${endpoint}`)
}
