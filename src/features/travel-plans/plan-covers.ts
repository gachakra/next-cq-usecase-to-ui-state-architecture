const placeIllustrations = new Map([
  ['清水寺', 'kiyomizu-dera.svg'],
  ['伏見稲荷大社', 'fushimi-inari.svg'],
  ['地中美術館', 'chichu-art-museum.svg'],
  ['兼六園', 'kenrokuen.svg'],
  ['大通公園', 'sapporo-odori-park.svg'],
  ['首里城', 'shuri-castle.svg'],
  ['厳島神社', 'itsukushima-shrine.svg'],
  ['太宰府天満宮', 'dazaifu-tenmangu.svg'],
  ['河口湖', 'fuji-lake.svg'],
  ['赤かぼちゃ', 'island-sea.svg'],
  ['松島・五大堂', 'island-sea.svg'],
])

export function planCover(visitNames: readonly string[]) {

  for (const name of visitNames) {
    const illustration = placeIllustrations.get(name)
    if (illustration) return illustration
  }

  return 'journey-landscape.svg'
}
