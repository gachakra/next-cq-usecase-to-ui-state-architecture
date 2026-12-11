import 'server-only'

import { v7 } from 'uuid'
import type { TravelPlanCreateRequest } from '../http/schemas/TravelPlanCreateRequestSchema'
import { TravelPlanResponseSchema } from '../http/schemas/TravelPlanResponseSchema'
import type { StoredTravelPlan } from './StoredTravelPlan'

/** 公開 Demo の技術的な保存上限。Domain の入力制約とは別。 */
export const TravelPlanSampleLimits = {
  MaxCreatedPlans: 100,
  LifetimeMs:      60 * 60 * 1000,
} as const

/**
 * 同一 module instance 内の Prototype persistence。永続化・ユーザー分離を保証しない。
 * Restart / HMR / Worker / Process / Serverless instance の境界を跨いで共有しない。
 * 有効期限を過ぎたレコードは list/find/create 時に除去する。満杯時は既存の有効な
 * レコードを追い出さず、新規作成を拒否する。固定表示 Fixture は別管理。
 */
export class TravelPlanStore {

  readonly #plans = new Map<string, { plan: StoredTravelPlan, expiresAt: number }>()

  constructor(private readonly now: () => number = Date.now) {}

  public list(): StoredTravelPlan[] {
    this.prune(this.now())
    return [...this.#plans.values()].map(({ plan }) => structuredClone(plan))
  }

  /** 有効期限を過ぎた対象は返さず、保存値の変更も許さない。 */
  public find(id: string): StoredTravelPlan | undefined {
    this.prune(this.now())
    const plan = this.#plans.get(id)?.plan
    return plan === undefined ? undefined : structuredClone(plan)
  }

  /**
   * 検証済み Server ingress のみを受ける。ID は Server が発行する。
   * clone / egress validation を確定前に済ませ、一回の Map.set で保存する。
   * undefined は Demo の容量不足を意味する。ID 発行前に拒否する。
   */
  public create(request: TravelPlanCreateRequest): StoredTravelPlan | undefined {
    const now = this.now()
    this.prune(now)
    if (this.#plans.size >= TravelPlanSampleLimits.MaxCreatedPlans) {
      return undefined
    }

    const id = v7()
    if (this.#plans.has(id)) {
      throw new Error('Generated TravelPlan ID already exists.')
    }
    const candidate: StoredTravelPlan = {
      id,
      title:                  request.plan_title,
      destination_region_ids: [...request.destination_region_ids],
      start_date:             request.start_date,
      end_date:               request.end_date,
      ...(Object.hasOwn(request, 'description') ? { description: request.description } : {}),
      highlights: [...request.highlights],
      // Deferred: visits の生成・検証は後続 Slice。
    }
    const stored = TravelPlanResponseSchema.parse(candidate)
    const result = structuredClone(stored)
    this.#plans.set(id, { plan: stored, expiresAt: now + TravelPlanSampleLimits.LifetimeMs })
    return result
  }

  private prune(now: number): void {
    for (const [id, entry] of this.#plans) {
      if (entry.expiresAt <= now) {
        this.#plans.delete(id)
      }
    }
  }
}

export const travelPlanStore = new TravelPlanStore()
