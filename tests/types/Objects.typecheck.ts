import { Objects } from '@/support/Object/Objects'

// Nu の CostEstimateChanges / Money / Visit ID の構造・型境界を
// test-local fixture で再現する。対象外 Kernel の実装は導入しない。
declare const visitIdBrand: unique symbol
type VisitId = string & { readonly [visitIdBrand]: true }

interface Money {
  readonly amount: number
  readonly currency: 'JPY'
}

interface CostEstimateChanges {
  readonly name?: string
  readonly amount?: Money
  readonly visitId?: VisitId | undefined
}

const Money = {
  create(amount: number, currency: Money['currency'] = 'JPY'): Money {
    return { amount, currency }
  },
} as const

declare const changes: CostEstimateChanges

const result = Objects.mapOwnProperties(changes, {
  name:   name => name?.length ?? 0,
  amount: amount => amount?.amount.toString() ?? '',
  visitId: visitId => visitId === undefined ? undefined : true,
})

const name: number | undefined = result.name
const amount: string | undefined = result.amount
const visitId: boolean | undefined = result.visitId
void [name, amount, visitId]

// @ts-expect-error mapper の戻り値から number を推論し、string にはできない。
const wrongName: string | undefined = result.name
void wrongName

// @ts-expect-error typo は literal でも拒否する。
Objects.mapOwnProperties(changes, { nam: (name: string) => name })

const invalidMappers = {
  name: (name: string | undefined) => name,
  nam:  (name: string) => name,
}
// @ts-expect-error 可視の余分な key は変数経由でも拒否する。
Objects.mapOwnProperties(changes, invalidMappers)

// @ts-expect-error optional source field は undefined も受け取る必要がある。
Objects.mapOwnProperties(changes, { name: (name: string) => name })

// @ts-expect-error source property と異なる mapper input type を拒否する。
Objects.mapOwnProperties(changes, { name: (name: number) => name })

const onlyName = Objects.mapOwnProperties(changes, { name: name => name?.length ?? 0 })
// @ts-expect-error mapper 未指定の key は結果型に含まれない。
void onlyName.amount

const validated: CostEstimateChanges = Objects.mapOwnProperties(changes, {
  name:    name => name ?? '',
  amount:  amount => Money.create(amount?.amount ?? NaN, amount?.currency),
  visitId: visitId => visitId,
})
void validated

const requiredSource = { value: 1 }
const maybeOwn = Objects.mapOwnProperties(requiredSource, { value: value => value.toString() })
// @ts-expect-error required source key でも own property の存在は型だけでは保証できない。
const definitelyPresent: string = maybeOwn.value
void definitelyPresent

declare const union: { kind: 'a', shared: number, a: string }
    | { kind: 'b', shared: string, b: number }
const common = Objects.mapOwnProperties(union, { shared: value => String(value) })
const commonResult: string | undefined = common.shared
void commonResult
// @ts-expect-error union は branch 固有 key を使う前に narrow する。
Objects.mapOwnProperties(union, { a: (value: string) => value })

declare const indexed: Record<string, number>
const dictionary = Objects.mapOwnProperties(indexed, { x: value => value.toString() })
const entry: string | undefined = dictionary.x
void entry

const symbol = Symbol('key')
const special = Objects.mapOwnProperties({ [symbol]: 3, 1: 'text' }, {
  [symbol]: value => value.toString(),
  1:        value => value.length,
})
const symbolResult: string | undefined = special[symbol]
const numberResult: number | undefined = special[1]
void [symbolResult, numberResult]

// @ts-expect-error non-canonical numeric string は number key の別名ではない。
Objects.mapOwnProperties({ 1: 'text' }, { '01': (value: string) => value })

const optional: { name?: (name: string | undefined) => number } = {}
const optionalResult = Objects.mapOwnProperties(changes, optional)
const optionalName: number | undefined = optionalResult.name
void optionalName

function requiresThis(this: { multiplier: number }, value: number): number {
  return this.multiplier * value
}

// @ts-expect-error mapper に receiver は渡さないため、明示的な this を要求する関数は拒否する。
Objects.mapOwnProperties({ value: 2 }, { value: requiresThis })

// 呼び出し側が receiver を束縛済みなら mapper として利用できる。
const bound = Objects.mapOwnProperties({ value: 2 }, { value: requiresThis.bind({ multiplier: 3 }) })
const boundValue: number | undefined = bound.value
void boundValue

declare const optionalPrototypeKey: { toString?: string }
const mappedPrototypeKey = Objects.mapOwnProperties(optionalPrototypeKey, {
  toString: value => value?.length ?? 0,
})
const mappedLength: number | undefined = mappedPrototypeKey.toString
void mappedLength

const plainMapping = Objects.mapOwnProperties({ amount: 2 }, {
  amount: value => value * 2,
})
const noHasOwnProperty: undefined = plainMapping.hasOwnProperty
const noToString: undefined = plainMapping.toString
const noConstructor: undefined = plainMapping.constructor
const noValueOf: undefined = plainMapping.valueOf
void [noHasOwnProperty, noToString, noConstructor, noValueOf]

// @ts-expect-error null prototype に暗黙の Object.prototype method は存在しない。
plainMapping.hasOwnProperty('amount')
// @ts-expect-error 未マップの toString は呼び出せない。
plainMapping.toString()

const mappedMember = Objects.mapOwnProperties({ hasOwnProperty: 2 }, {
  hasOwnProperty: value => value * 2,
})
const memberValue: number | undefined = mappedMember.hasOwnProperty
void memberValue

const mappedCallable = Objects.mapOwnProperties({ toString: 2 }, {
  toString: value => () => String(value * 2),
})
const callableValue: string | undefined = mappedCallable.toString?.()
void callableValue

type BranchSource = { kind: string, toString: number, amount: number }
type BranchOutput = { kind: 'text', toString: string } | { kind: 'amount', amount: number }

const branchSource: BranchSource = { kind: 'text', toString: 2, amount: 5 }

const textBranch = Objects.mapOwnProperties<BranchSource, BranchOutput>(branchSource, {
  kind:     () => 'text',
  toString: value => String(value),
})
if (textBranch.kind === 'text') {
  const textValue: string | undefined = textBranch.toString
  // @ts-expect-error 同名 key のある分岐では mapper の戻り値を消してはならない。
  const absentText: undefined = textBranch.toString
  void [textValue, absentText]
}

const amountBranch = Objects.mapOwnProperties<BranchSource, BranchOutput>(branchSource, {
  kind:   () => 'amount',
  amount: value => value * 2,
})
if (amountBranch.kind === 'amount') {
  const amountValue: number | undefined = amountBranch.amount
  const absentMethod: undefined = amountBranch.toString
  void [amountValue, absentMethod]
  // @ts-expect-error 同名 key のない分岐では標準 method を呼び出せない。
  amountBranch.toString()
}
