/**
 * TypeScript の number literal key と JavaScript の対応する string key を同じ property として扱う。
 * 数値に変換できるだけの別名（例: '01'）を同一視しない。
 */
type SourcePropertyKey<Source, Key> = Key extends keyof Source
    ? Key
    : Key extends `${infer Numeric extends number}`
        ? `${Numeric}` extends Key
            ? Numeric extends keyof Source ? Numeric : never
            : never
        : Key extends number
            ? `${Key}` extends keyof Source ? `${Key}` : never
            : never

/**
 * null prototype の結果に存在しない Object.prototype の標準 member を隠す。
 * union の場合は分岐ごとに標準 member を判定する。keyof を union 全体に適用すると、
 * 特定の分岐にだけ存在する mapper の key まで隠してしまうため。
 * mapper が指定された同名 key は、変換結果の型をそのまま使用する。
 */
type OwnPropertyMapping<Output extends object> = Output extends unknown
    ? Partial<Output> & {
      // eslint-disable-next-line @typescript-eslint/no-wrapper-object-types -- Object.prototype の標準 member を型から除外するために必要。
      [Key in Exclude<keyof Object, keyof Output>]?: never
    }
    : never

/**
 * JavaScript object の構造・Property Presence を扱う domain-agnostic utility。
 */
export const Objects = {
  /**
   * string key の field を持つ object として検査可能かを判定する。
   *
   * @param value 検査対象の unknown value。
   * @returns null と Array を除く object なら true。field value は unknown のまま保持する。
   */
  isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object'
        && value !== null
        && !Array.isArray(value)
  },

  /**
   * 指定された mapper に対応する source の own property を変換し、
   * 新しい object として返す。
   *
   * Own は単なる実装上の詳細ではなく、明示的に存在する Property
   * だけを処理するという Semantic Contract の一部である。
   *
   * ## Property Presence
   *
   * Property の省略と、明示的な `undefined` を区別する。
   *
   * | Source property | Mapper | Result property |
   * | --- | --- | --- |
   * | own value | あり | 変換結果 |
   * | own undefined | あり | undefined を引数とした変換結果 |
   * | 省略 | あり | 生成しない |
   * | 継承 | あり | 生成しない |
   * | own property | なし | 生成しない |
   *
   * mapper の戻り値が `undefined` でも、Result property は生成する。
   *
   * ## Mapper
   *
   * - mapper object 自身が所有する key のみを処理する。
   * - 処理順序は `Reflect.ownKeys` に従う。
   * - string / symbol key を扱う。
   *   number key は JavaScript の string key として扱う。
   * - non-enumerable property も変換対象とする。
   * - source に own property がなければ、対応する mapper は読み出さない。
   * - `undefined` の mapper は未指定として扱う。
   * - 処理対象の mapper が undefined 以外の非関数なら TypeError とする。
   * - 対象となる getter の読み出しは一度だけ行う。
   * - mapper に this は束縛しない。
   * - mapper が throw した Error はそのまま伝播する。
   *
   * ## Result Object
   *
   * - source / mappers 自体は変更しない。
   * - 未指定の property はコピーしない。
   * - `Object.create(null)` による null prototype の object を返す。
   * - 省略した key の読み出しで Object.prototype の値を返さない。
   * - `__proto__` も通常の data property として扱う。
   * - 生成する property の属性は以下のとおり。
   *
   *   | Attribute | Value |
   *   | --- | --- |
   *   | enumerable | true |
   *   | writable | true |
   *   | configurable | true |
   *
   * Object.prototype の method に依存せず、
   * Property Presence の確認には `Object.hasOwn` 等を使用する。
   *
   * ## Type Contract
   *
   * - source の型に存在する key のみを mapper に指定できる。
   * - source が union の場合は、各分岐の共通 key を対象とする。
   * - number literal key と対応する string key を同一視するが、
   *   数値に変換できるだけの別名（例: '01'）は同一視しない。
   * - mapper の引数型は source の property 型から推論する。
   * - 結果の property 型は mapper の戻り値型から推論する。
   * - 明示的な this を必要とする mapper は型検査で拒否する。
   * - required property でも runtime で own とは限らないため、
   *   結果は Partial とする。
   * - 未マップの Object 標準 member は optional never として表し、
   *   暗黙の prototype method 呼び出しを拒否する。
   * - 同名 key が mapper の対象なら、その変換結果の型を維持する。
   * - output が union の場合は、標準 member の除外を各分岐に適用する。
   *
   * ## Responsibility Boundary
   *
   * 本 Operation は Property Presence と値の変換機構のみを扱う。
   * Domain validation、API null への変換、partial update の意味などは
   * mapper / caller が所有する。
   *
   * ## Limitations
   *
   * - getter や mapper が処理中に source / mappers の構造を
   *   変更した場合の結果は保証しない。
   * - 別の型への拡大代入後まで null prototype の型契約を保証しない。
   * - index signature や構造的型付けによって失われた key の情報を
   *   静的に検出することはできない。
   *
   * @param source 変換元の object。
   * @param mappers Property ごとの変換関数。
   * @returns Property Presence を維持した変換結果。
   * @throws 不正な mapper に対する TypeError、または変換処理中の例外。
   *
   * @example
   * ```ts
   * const source: {
   *   name: string
   *   amount?: number
   *   visitId?: string | undefined
   * } = {
   *   name: 'Tokyo',
   *   visitId: undefined,
   * }
   *
   * const result = Objects.mapOwnProperties(source, {
   *   name: name => name.toUpperCase(),
   *   amount: amount => amount ?? 0,
   *   visitId: visitId => visitId,
   * })
   *
   * // Result (null prototype):
   * // { name: 'TOKYO', visitId: undefined }
   *
   * Object.hasOwn(result, 'amount')  // false
   * Object.hasOwn(result, 'visitId') // true
   * ```
   */
  mapOwnProperties<Source extends object, Output extends object>(
      source: Source,
      mappers: {
        [Key in keyof Output]: [SourcePropertyKey<Source, Key>] extends [never]
            ? never
            : ((this: void, value: Source[SourcePropertyKey<Source, Key>]) => Output[Key]) | undefined
      },
  ): OwnPropertyMapping<Output> {

    const result: OwnPropertyMapping<Output> = Object.create(null)

    for (const key of Reflect.ownKeys(mappers)) {
      if (!Object.hasOwn(source, key)) {
        continue
      }

      const mapper: unknown = Reflect.get(mappers, key)
      if (mapper === undefined) {
        continue
      }
      if (typeof mapper !== 'function') {
        throw new TypeError('Expected an own property mapper.')
      }

      const value: unknown = Reflect.get(source, key)
      const mapped: unknown = Reflect.apply(
          mapper,
          undefined,
          [value],
      )
      Object.defineProperty(
          result,
          key,
          {
            value:        mapped,
            writable:     true,
            enumerable:   true,
            configurable: true,
          },
      )
    }

    return result
  },
} as const
