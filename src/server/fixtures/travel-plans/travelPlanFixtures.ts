import 'server-only'

/**
 * 開発時の通常取得で返すサンプル。日時と表示順は既存の画面動作を引き継ぐ。
 */
export const travelPlanFixtures = [
  {
    id:         'sample-naoshima',
    title:      '島とアートをめぐる秋休み',
    ready:      false,
    startDate:  '2026-10-11',
    endDate:    '2026-10-14',
    regions:    ['四国'],
    visitNames: ['地中美術館'],
  },
  {
    id:         'sample-kyoto',
    title:      '秋の京都を歩く',
    ready:      true,
    startDate:  '2026-11-01',
    endDate:    '2026-11-03',
    regions:    ['関西'],
    visitNames: ['清水寺'],
  },
  {
    id:         'sample-hokkaido',
    title:      '雪景色の週末',
    ready:      false,
    startDate:  '2027-01-20',
    endDate:    '2027-01-22',
    regions:    ['北海道'],
    visitNames: ['小樽運河', '大通公園'],
  },
  {
    id:         'sample-kanazawa',
    title:      '金沢の日帰り小旅行',
    ready:      true,
    startDate:  '2026-10-11',
    endDate:    '2026-10-11',
    regions:    ['中部'],
    visitNames: ['兼六園'],
  },
  {
    id:         'sample-okinawa',
    title:      '冬の海を眺める',
    ready:      false,
    startDate:  '2027-02-10',
    endDate:    '2027-02-13',
    regions:    ['沖縄'],
    visitNames: [],
  },
] as const
