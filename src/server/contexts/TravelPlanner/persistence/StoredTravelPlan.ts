import type { StoredRegionId } from './StoredRegionId'

/** Server 内部の作成済みレコード。Client Domain や UI Summary とは独立する。 */
export interface StoredTravelPlan {
  id: string
  title: string
  destination_region_ids: StoredRegionId[]
  start_date: string
  end_date: string | null
  description?: string | null
  highlights: string[]
  // Deferred: Visit の永続化は後続 Slice。
}
