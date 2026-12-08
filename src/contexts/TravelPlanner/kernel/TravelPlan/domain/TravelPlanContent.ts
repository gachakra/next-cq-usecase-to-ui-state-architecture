import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import type { TravelPlanTitle } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle'

/**
 * 旅行プランの6つの Content field を定義する Domain の canonical representation。
 * ID / HTTP / Form lifecycle を含まず、title は Domain value を使用する。
 * description の absence と own undefined を保持し、transport の null は持ち込まない。
 * 型の共有は全 field の runtime validation を保証するものではない。
 */
export interface TravelPlanContent {

  readonly title: TravelPlanTitle

  /** 一つ以上の重複しない行き先 Region。選択順を保持する。 */
  readonly destinationRegionIds: readonly RegionId[]

  readonly startDate: string

  /**
   * 帰着予定の暦日。未定でも項目を持ち、内部では undefined で表す。
   */
  readonly endDate: string | undefined

  readonly description?: string | undefined

  readonly highlights: readonly string[]
}
