import { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import { DateTimes } from '@/support/DateTime/DateTimes'

import type { TravelPlanContentForm } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/TravelPlanContentForm'

/**
 * TravelPlan 作成・編集で共有する複数項目の Presentation-level validity policy。
 *
 * Form companion の公開 API から委譲される pure / non-mutating な判定を所有する。
 * Server の authoritative validation や HTTP schema は参照せず、実行 lifecycle や
 * 保存許可も判断しない。Form への依存は型だけとし、companion を呼び戻さない。
 */
export const TravelPlanContentFormValidation = {

  /**
   * title は trim 後の長さ 1〜80、行き先は1件以上の重複しない既知の地域。
   * 出発日の実在性と、帰着日が入力された場合は実在性と日付順序を検証する。
   * 空の highlights は許可し、各要素は1文字以上。
   * description は空文字・whitespace を含め許可し、title を含む入力値は書き換えない。
   */
  isValid(form: TravelPlanContentForm): boolean {

    const titleLength = form.title.trim().length
    const hasValidReturnDate = form.endDate === ''
        || (DateTimes.isValidYmd(form.endDate) && form.startDate <= form.endDate)

    return titleLength >= 1
        && titleLength <= 80
        && form.destinationRegionIds.length >= 1
        && form.destinationRegionIds.every(RegionId.isValid)
        && new Set(form.destinationRegionIds).size === form.destinationRegionIds.length
        && DateTimes.isValidYmd(form.startDate)
        && hasValidReturnDate
        && form.highlights.every(highlight => highlight.length >= 1)
        // Deferred: Visit 入力導入時に重複禁止を再評価する。
        // && new Set(form.visits.map(visit => visit.placeId)).size === form.visits.length
  },
} as const
