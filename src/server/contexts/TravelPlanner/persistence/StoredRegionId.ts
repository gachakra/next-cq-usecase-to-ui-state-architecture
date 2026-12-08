/**
 * Server が保存・HTTP 検証に使う国内の広域エリア。Client Domain には依存しない。
 */
export const StoredRegionId = {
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

export type StoredRegionId = typeof StoredRegionId[keyof typeof StoredRegionId]
