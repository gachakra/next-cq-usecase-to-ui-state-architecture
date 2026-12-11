import 'server-only'

import { StoredRegionId } from '@/server/contexts/TravelPlanner/persistence/StoredRegionId'
import type { StoredTravelPlan } from '@/server/contexts/TravelPlanner/persistence/StoredTravelPlan'
import { projectTravelPlanSummary } from '@/server/contexts/TravelPlanner/http/projectTravelPlanSummary'

/**
 * 通常 API の公開用固定サンプル。List と Find が同一 ID / 基本情報を参照する。
 * 旧表示用 sample ID は Detail の UUID v7 受理契約に合わせて置換する。
 * ready / visitNames は既存 List の表示用情報であり Visit の永続化ではない。
 */
const samples: readonly {
  plan: StoredTravelPlan
  ready: boolean
  visitNames: readonly string[]
}[] = [
  {
    plan: {
      id:                     '019a0000-0000-7000-8000-000000000001',
      title:                  '島とアートをめぐる秋休み',
      destination_region_ids: [StoredRegionId.Shikoku],
      start_date:             '2026-10-11',
      end_date:               '2026-10-14',
      highlights:             [],
    },
    ready:      false,
    visitNames: ['地中美術館'],
  },
  {
    plan: {
      id:                     '019a0000-0000-7000-8000-000000000002',
      title:                  '秋の京都を歩く',
      destination_region_ids: [StoredRegionId.Kansai],
      start_date:             '2026-11-01',
      end_date:               '2026-11-03',
      highlights:             [],
    },
    ready:      true,
    visitNames: ['清水寺'],
  },
  {
    plan: {
      id:                     '019a0000-0000-7000-8000-000000000003',
      title:                  '雪景色の週末',
      destination_region_ids: [StoredRegionId.Hokkaido],
      start_date:             '2027-01-20',
      end_date:               '2027-01-22',
      highlights:             [],
    },
    ready:      false,
    visitNames: ['小樽運河', '大通公園'],
  },
  {
    plan: {
      id:                     '019a0000-0000-7000-8000-000000000004',
      title:                  '金沢の日帰り小旅行',
      destination_region_ids: [StoredRegionId.Chubu],
      start_date:             '2026-10-11',
      end_date:               '2026-10-11',
      highlights:             [],
    },
    ready:      true,
    visitNames: ['兼六園'],
  },
  {
    plan: {
      id:                     '019a0000-0000-7000-8000-000000000005',
      title:                  '冬の海を眺める',
      destination_region_ids: [StoredRegionId.Okinawa],
      start_date:             '2027-02-10',
      end_date:               '2027-02-13',
      highlights:             [],
    },
    ready:      false,
    visitNames: [],
  },
]

export const travelPlanFixtures = samples.map(({ plan, ready, visitNames }) => ({
  ...projectTravelPlanSummary(plan),
  ready,
  visitNames,
}))

/** 固定サンプルは作成済みレコードの TTL / capacity に含めない。 */
export function findTravelPlanFixture(id: string): StoredTravelPlan | undefined {
  const plan = samples.find(sample => sample.plan.id === id)?.plan
  return plan === undefined ? undefined : structuredClone(plan)
}
