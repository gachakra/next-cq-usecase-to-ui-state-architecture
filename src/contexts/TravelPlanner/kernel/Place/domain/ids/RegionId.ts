const regionIds = {
  Hokkaido: 'hokkaido',
  Tohoku:   'tohoku',
  Kanto:    'kanto',
  Chubu:    'chubu',
  Kansai:   'kansai',
  Chugoku:  'chugoku',
  Shikoku:  'shikoku',
  Kyushu:   'kyushu',
  Okinawa:  'okinawa',
} as const

/**
 * 国内の広域 Region を識別する安定したコード。Spot の UUID v7 とは区別する。
 */
export type RegionId = typeof regionIds[keyof typeof regionIds]

const allRegionIds: readonly RegionId[] = Object.freeze(Object.values(regionIds))
const knownRegionIds: ReadonlySet<unknown> = new Set(allRegionIds)

/**
 * 初期カタログの全 Region ID。表示言語や自由入力値から ID を生成しない。
 */
export const RegionId = {
  ...regionIds,
  all: allRegionIds,

  isValid(value: unknown): value is RegionId {
    return knownRegionIds.has(value)
  },
} as const
