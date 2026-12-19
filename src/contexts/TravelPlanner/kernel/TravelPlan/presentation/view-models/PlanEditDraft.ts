import type { TravelPlan } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan'
import { TravelPlanContentForm } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm'

/**
 * 取得済みの Plan から独立した未保存入力。Highlight の DOM identity は保存値と区別する。
 * 画面は対象 ID ごとに Draft の寿命を所有し、取得前には Draft を持たない。
 */
export interface PlanEditDraft {
  readonly form: TravelPlanContentForm
  readonly highlightKeys: readonly number[]
  readonly nextHighlightKey: number
}

export const PlanEditDraft = {

  /**
   * 取得済みデータで初回だけ初期化する。別の取得結果が到着しても、
   * 同じ画面 scope の未保存入力を上書きしない。別 ID への切り替えは caller が扱う。
   */
  initialize(current: PlanEditDraft | undefined, plan: TravelPlan): PlanEditDraft {
    if (current !== undefined) {
      return current
    }

    const form = TravelPlanContentForm.fromPlan(plan)
    return {
      form,
      highlightKeys:    form.highlights.map((_, index) => index),
      nextHighlightKey: form.highlights.length,
    }
  },
} as const
