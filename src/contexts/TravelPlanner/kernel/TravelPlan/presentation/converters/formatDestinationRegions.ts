import { Region } from '@/contexts/TravelPlanner/kernel/Place/domain/entities/Region'
import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'

/** プランに記録された順に、行き先の地域名を読み取り用の表示へ変換する。 */
export function formatDestinationRegions(ids: readonly RegionId[]): string {
  return ids.map(id => Region.nameOf(id)).join('・')
}
