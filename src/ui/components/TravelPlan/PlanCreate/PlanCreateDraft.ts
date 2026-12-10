import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import { TravelPlanContentForm } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm'

/**
 * Create の編集 scope。Form を入力値の唯一の正本とし、初期タイトルの
 * 生成履歴と Highlight 行の DOM identity は保存対象に含めない。
 */
export interface PlanCreateDraft {
  readonly form: TravelPlanContentForm
  readonly titleResolved: boolean
  readonly highlightKeys: readonly number[]
  readonly nextHighlightKey: number
}

/**
 * Form の純粋な契約は変更せず、UI 編集操作に伴う metadata と入力値を
 * 同一の immutable snapshot として更新する。React の updater でも副作用を起こさない。
 */
export const PlanCreateDraft = {
  new(initialRegionIds: readonly RegionId[]): PlanCreateDraft {
    return {
      form:             TravelPlanContentForm.new(initialRegionIds),
      titleResolved:    initialRegionIds.length > 0,
      highlightKeys:    [],
      nextHighlightKey: 0,
    }
  },

  changeTitle(draft: PlanCreateDraft, title: string): PlanCreateDraft {
    return {
      ...draft,
      titleResolved: true,
      form:          { ...draft.form, title },
    }
  },

  changeRegions(draft: PlanCreateDraft, destinationRegionIds: RegionId[]): PlanCreateDraft {

    const resolveTitle = !draft.titleResolved && destinationRegionIds.length > 0

    return {
      ...draft,
      titleResolved: draft.titleResolved || resolveTitle,
      form:          {
        ...draft.form,
        destinationRegionIds: [...destinationRegionIds],
        title:                resolveTitle
            ? TravelPlanContentForm.initialTitle(destinationRegionIds)
            : draft.form.title,
      },
    }
  },

  /** Native Date Input の連続編集を維持し、確定前の逆順はそのまま保持する。 */
  changeStartDate(draft: PlanCreateDraft, startDate: string): PlanCreateDraft {
    return {
      ...draft,
      form: { ...draft.form, startDate },
    }
  },

  changeEndDate(draft: PlanCreateDraft, endDate: string): PlanCreateDraft {
    return {
      ...draft,
      form: { ...draft.form, endDate },
    }
  },

  /** Focus 離脱・送信などの明示的な確定境界でのみ日付を整列する。 */
  commitDates(draft: PlanCreateDraft): PlanCreateDraft {
    const form = TravelPlanContentForm.orderDates(draft.form)
    return form === draft.form ? draft : { ...draft, form }
  },

  addHighlight(draft: PlanCreateDraft): PlanCreateDraft {
    return {
      ...draft,
      highlightKeys:    [...draft.highlightKeys, draft.nextHighlightKey],
      nextHighlightKey: draft.nextHighlightKey + 1,
      form:             { ...draft.form, highlights: [...draft.form.highlights, ''] },
    }
  },

  changeHighlight(
      draft: PlanCreateDraft,
      key: number,
      value: string,
  ): PlanCreateDraft {
    return {
      ...draft,
      form: {
        ...draft.form,
        highlights: draft.form.highlights.map((current, index) =>
            draft.highlightKeys[index] === key ? value : current),
      },
    }
  },

  removeHighlight(draft: PlanCreateDraft, key: number): PlanCreateDraft {
    return {
      ...draft,
      highlightKeys: draft.highlightKeys.filter(current => current !== key),
      form: {
        ...draft.form,
        highlights: draft.form.highlights.filter((_, index) => draft.highlightKeys[index] !== key),
      },
    }
  },
} as const
