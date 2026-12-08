import { RegionId } from '../ids/RegionId'

/**
 * 国内の広域エリア。プランの行き先と Spot の所在を表す Place Kernel の公開概念。
 */
export interface Region {

  readonly id: RegionId

  readonly name: string
}

const namesById: Readonly<Record<RegionId, string>> = {
  [RegionId.Hokkaido]: '北海道',
  [RegionId.Tohoku]:   '東北',
  [RegionId.Kanto]:    '関東',
  [RegionId.Chubu]:    '中部',
  [RegionId.Kansai]:   '関西',
  [RegionId.Chugoku]:  '中国',
  [RegionId.Shikoku]:  '四国',
  [RegionId.Kyushu]:   '九州',
  [RegionId.Okinawa]:  '沖縄',
}

const allRegions: readonly Region[] = Object.freeze(RegionId.all.map(id => Object.freeze({ id, name: namesById[id] })))

/**
 * 固定カタログは操作やリクエストを跨いで共有できる読み取り専用の値。
 */
export const Region = {
  all: allRegions,

  nameOf(id: RegionId): string {
    return namesById[id]
  },
} as const
