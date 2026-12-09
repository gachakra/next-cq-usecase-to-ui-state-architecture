import { Region } from '@/contexts/TravelPlanner/kernel/Place/domain/entities/Region'
import { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'

export interface RegionOption {

  readonly value: RegionId

  readonly label: string
}

const options: readonly RegionOption[] = Region.all.map(region => ({
  value: region.id,
  label: region.name,
}))

const readings: Record<RegionId, string> = {
  [RegionId.Hokkaido]: 'ほっかいどう',
  [RegionId.Tohoku]:   'とうほく',
  [RegionId.Kanto]:    'かんとう',
  [RegionId.Chubu]:    'ちゅうぶ',
  [RegionId.Kansai]:   'かんさい',
  [RegionId.Chugoku]:  'ちゅうごく',
  [RegionId.Shikoku]:  'しこく',
  [RegionId.Kyushu]:   'きゅうしゅう',
  [RegionId.Okinawa]:  'おきなわ',
}

/**
 * 固定の地域候補を Domain の並びで表示する。検索では漢字に加えてかなの読み方と
 * 地域コードも受け付け、半角やカタカナによる入力を同じ候補に揃える。
 */
export const RegionOption = {
  matching(input: string): readonly RegionOption[] {

    const term = input.normalize('NFKC').trim().toLowerCase()
        .replace(/[ァ-ヶ]/gu, char => String.fromCharCode(char.charCodeAt(0) - 0x60))

    return options.filter(({ label, value }) => (
          label.includes(term)
          || readings[value].includes(term)
          || value.includes(term)
      ))
  },
} as const
