import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { describe, it } from 'node:test'
import { z } from 'zod'

const sourceRoot = new URL('../src/', import.meta.url)
const resolver = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.startsWith(sourceRoot.href)) {
      const base = specifier.startsWith('@/')
          ? new URL(specifier.slice(2), sourceRoot)
          : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : undefined
      if (base) {
        const target = new URL(base.href + '.ts')
        if (existsSync(target)) {
          return nextResolve(target.href, context)
        }
      }
    }
    return nextResolve(specifier, context)
  },
})

const { TravelPlanCreateRequestSchema: ClientRequest } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/schemas/TravelPlanCreateRequestSchema.ts')
const { TravelPlanResponseSchema: ClientResponse } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/schemas/TravelPlanResponseSchema.ts')
const { TravelPlanCreateRequestSchema: ServerRequest } = await import('../src/server/contexts/TravelPlanner/http/schemas/TravelPlanCreateRequestSchema.ts')
const { TravelPlanResponseSchema: ServerResponse } = await import('../src/server/contexts/TravelPlanner/http/schemas/TravelPlanResponseSchema.ts')
const { TravelPlanMapper } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/mappers/TravelPlanMapper.ts')
const { TravelPlanTitle } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/value-objects/TravelPlanTitle.ts')
const { TravelPlanRepositoryError, TravelPlanRepositoryErrorCode } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/errors/TravelPlanRepositoryError.ts')
const { TravelPlanCreateUseCaseError } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/usecases/errors/TravelPlanCreateUseCaseError.ts')
const { TravelPlanInvariantError, TravelPlanInvariantErrorCode } = await import('../src/contexts/TravelPlanner/kernel/TravelPlan/domain/errors/TravelPlanInvariantError.ts')
const { UiError } = await import('../src/framework/error/UiError.ts')
const { HttpApiError } = await import('../src/support/Http/errors/HttpApiError.ts')
const { ApiRequestSchemaContractError } = await import('../src/support/Http/errors/ApiRequestSchemaContractError.ts')
const { ApiResponseMappingError } = await import('../src/support/Http/errors/ApiResponseMappingError.ts')
const { ApiResponseSchemaContractError } = await import('../src/support/Http/errors/ApiResponseSchemaContractError.ts')
const { UseCaseErrorTranslation } = await import('../src/framework/error/UseCaseErrorTranslation.ts')
const { RepositoryErrorTranslation } = await import('../src/framework/error/RepositoryErrorTranslation.ts')
const { Errors } = await import('../src/support/Error/Errors.ts')
resolver.deregister()

// Nu b6130c8 の TravelPlanHttpApi / HttpContracts / WriteErrors Test の
// pure boundary assertion を移植。実 HTTP / Repository / UseCase の結合検証は後続。
const response = {
  id: '01a162e1-5b04-708d-b034-8f69ae651789',
  title: '秋の旅',
  destination_region_ids: ['shikoku'],
  start_date: '2026-10-11',
  end_date: '2026-10-14',
  highlights: ['美術館'],
}
const content = {
  title: TravelPlanTitle.parse('  新しい旅  '),
  destinationRegionIds: ['kansai'],
  startDate: '2028-02-29',
  endDate: undefined,
  highlights: [],
}
const request = {
  plan_title: '新しい旅',
  destination_region_ids: ['kansai'],
  start_date: '2028-02-29',
  end_date: null,
  highlights: [],
}

describe('独立した Create transport contracts', () => {
  for (const [dates, accepted] of [
    [{ start_date: '0000-02-29', end_date: null }, false],
    [{ end_date: '0000-02-29' }, false],
    [{ start_date: '0001-01-01', end_date: '9999-12-31' }, true],
    [{ end_date: null }, true],
  ]) {
    it('Client / Server response の暦日範囲: ' + JSON.stringify(dates), () => {
      assert.equal(ClientResponse.safeParse({ ...response, ...dates }).success, accepted)
      assert.equal(ServerResponse.safeParse({ ...response, ...dates }).success, accepted)
    })
  }

  it('Create candidate は ID / status を含めず、帰着日未定を null に変換する', () => {
    const candidate = TravelPlanMapper.toCreateRequest(content)
    assert.deepEqual(candidate, request)
    assert.deepEqual(ClientRequest.parse(candidate), request)
    assert.deepEqual(ServerRequest.parse(candidate), request)
    assert.notEqual(candidate.destination_region_ids, content.destinationRegionIds)
    assert.notEqual(candidate.highlights, content.highlights)
  })

  for (const description of [{}, { description: undefined }, { description: '説明' }]) {
    it('description の absence / own undefined / 値を保持する: ' + String(Object.hasOwn(description, 'description')) + '/' + String(description.description), () => {
      const candidate = TravelPlanMapper.toCreateRequest({ ...content, ...description })
      const expected = Object.hasOwn(description, 'description') ? { description: description.description ?? null } : {}
      assert.deepEqual(candidate, { ...request, ...expected })
      for (const schema of [ClientRequest, ServerRequest]) {
        assert.deepEqual(schema.parse(candidate), candidate)
      }
      for (const schema of [ClientResponse, ServerResponse]) {
        const dto = schema.parse({ ...response, end_date: null, highlights: [], ...expected })
        const domain = TravelPlanMapper.toDomain(dto)
        assert.equal(domain.id, response.id)
        assert.equal(Object.hasOwn(domain, 'endDate'), true)
        assert.equal(domain.endDate, undefined)
        assert.equal(Object.hasOwn(domain, 'description'), Object.hasOwn(description, 'description'))
        assert.equal(domain.description, description.description)
        assert.deepEqual(domain.highlights, [])
        assert.notEqual(domain.highlights, dto.highlights)
      }
    })
  }

  for (const fields of [
    { start_date: '2027-05-02', end_date: '2027-05-01' },
    { start_date: '2026-02-29' },
    { end_date: '0000-01-01' },
    { end_date: undefined },
    { destination_region_ids: [] },
    { destination_region_ids: ['kansai', 'kansai'] },
    { destination_region_ids: ['unknown'] },
    { highlights: [''] },
    { id: response.id },
    { status: 'draft' },
    { place_ids_to_visit: [] },
  ]) {
    it('Client / Server request が対象外・不正な入力を拒否する: ' + JSON.stringify(fields), () => {
      for (const schema of [ClientRequest, ServerRequest]) {
        assert.equal(schema.safeParse({ ...request, ...fields }).success, false)
      }
    })
  }

  it('Server ingress でも title の trim と文字数を検証する', () => {
    assert.equal(ServerRequest.parse({ ...request, plan_title: '  旅  ' }).plan_title, '旅')
    for (const title of ['', '  ', '旅'.repeat(81)]) {
      assert.equal(ServerRequest.safeParse({ ...request, plan_title: title }).success, false)
    }
  })

  it('response の canonical ID と余分な Visit field を検証する', () => {
    for (const schema of [ClientResponse, ServerResponse]) {
      assert.equal(schema.safeParse(response).success, true)
      for (const id of ['demo', response.id.toUpperCase()]) {
        assert.equal(schema.safeParse({ ...response, id }).success, false)
      }
      assert.equal(schema.safeParse({ ...response, visits: [] }).success, false)
      assert.equal(schema.safeParse({ ...response, highlights: null }).success, false)
    }
  })
})

describe('Create の Error translation', () => {
  function assertUi(error, code, traceId, userMessage) {
    const ui = UiError.from(error)
    assert.equal(ui.code, code)
    assert.equal(ui.traceId, traceId)
    assert.equal(ui.userMessage, userMessage)
    assert.equal(ui.message, userMessage)
    assert.equal(ui.cause, error)
    assert.equal(UiError.from(ui), ui)
  }

  it('不正 Response を Unexpected とし、原因と trace を保持する', () => {
    const original = new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidTitleLength)
    const mapping = new ApiResponseMappingError(original, 'trace-response')
    const repo = TravelPlanRepositoryError.from(mapping)
    const failure = TravelPlanCreateUseCaseError.from(repo)
    assert.ok(failure instanceof TravelPlanCreateUseCaseError)
    assert.equal(failure.cause, repo)
    assert.equal(repo.cause, mapping)
    assert.equal(mapping.cause, original)
    assert.equal(repo.code, TravelPlanRepositoryErrorCode.InvalidResponse)
    assertUi(failure, 'UNEXPECTED', 'trace-response', '旅行プランの作成に失敗しました。')
  })

  it('title failure は元の trace と操作の安全な文言を保つ', () => {
    const original = Object.assign(new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidTitleLength), { traceId: 'trace-title' })
    const failure = TravelPlanCreateUseCaseError.from(original)
    assert.equal(failure.cause, original)
    assertUi(failure, 'INVALID_TITLE', 'trace-title', 'プラン名は1〜80文字で入力してください。')
    assert.equal(TravelPlanCreateUseCaseError.from(failure), failure)
  })

  it('503 の technical failure はサービス利用不可へ変換する', () => {
    const original = Object.assign(new Error('private upstream detail'), { traceId: 'trace-unavailable' })
    const transport = new HttpApiError(original, 503)
    const repo = TravelPlanRepositoryError.from(transport)
    const failure = TravelPlanCreateUseCaseError.from(repo)
    assert.equal(failure.cause, repo)
    assert.equal(repo.cause, transport)
    assert.equal(transport.cause, original)
    assert.equal(TravelPlanRepositoryError.from(repo), repo)
    assertUi(failure, 'TRAVEL_PLAN_UNAVAILABLE', 'trace-unavailable', '現在、旅行プランを作成できません。少し時間をおいてお試しください。')
  })

  it('request schema・response schema・422 を区別し cause を保持する', () => {
    const invalid = z.number().safeParse('bad').error
    for (const [original, expected] of [
      [new ApiResponseSchemaContractError(invalid, undefined), TravelPlanRepositoryErrorCode.InvalidResponse],
      [new ApiRequestSchemaContractError(invalid), TravelPlanRepositoryErrorCode.InvalidRequest],
      [new HttpApiError(new Error('invalid information'), 422), TravelPlanRepositoryErrorCode.InvalidRequest],
    ]) {
      const repo = TravelPlanRepositoryError.from(original)
      assert.equal(repo.code, expected)
      assert.equal(repo.cause, original)
      const failure = TravelPlanCreateUseCaseError.from(repo)
      assert.equal(failure.code, expected === TravelPlanRepositoryErrorCode.InvalidRequest ? 'INVALID_TRAVEL_PLAN_INFORMATION' : 'UNEXPECTED')
    }
  })

  it('Domain 入力不変条件違反と response 再構成 failure を区別する', () => {
    const invalid = new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidDestinationRegions)
    const input = TravelPlanCreateUseCaseError.from(invalid)
    const repositoryFailure = TravelPlanRepositoryError.from(new ApiResponseMappingError(invalid, 'trace-region'))
    assert.equal(repositoryFailure.code, TravelPlanRepositoryErrorCode.InvalidResponse)
    const read = TravelPlanCreateUseCaseError.from(repositoryFailure)
    assert.equal(input.code, 'INVALID_TRAVEL_PLAN_INFORMATION')
    assert.equal(input.userMessage, '旅行プランの入力内容を確認してください。')
    assert.equal(read.code, 'UNEXPECTED')
  })

  it('Mapping stage のみでは InvalidResponse とみなさず、direct cause の既知 invariant を識別する', () => {
    const nested = new Error('programming failure', {
      cause: new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidTitleLength),
    })
    for (const original of [new RangeError('private'), new TypeError('private'), nested, 'private', null]) {
      const mapping = new ApiResponseMappingError(original, 'trace-programming')
      const repo = TravelPlanRepositoryError.from(mapping)
      assert.equal(repo.code, TravelPlanRepositoryErrorCode.Unexpected)
      assert.equal(repo.cause, mapping)
      assert.equal(mapping.cause, original)
      assertUi(TravelPlanCreateUseCaseError.from(repo), 'UNEXPECTED', 'trace-programming', '旅行プランの作成に失敗しました。')
    }
    for (const original of [new RangeError('private'), new TravelPlanInvariantError(TravelPlanInvariantErrorCode.InvalidTitleLength)]) {
      assert.equal(TravelPlanRepositoryError.from(original).code, TravelPlanRepositoryErrorCode.Unexpected)
    }
    assert.equal(TravelPlanCreateUseCaseError.from(new RangeError('private')).code, 'UNEXPECTED')
  })

  it('予期しない Error の内部文言を UI に露出しない', () => {
    const original = new Error('private detail')
    const ui = UiError.from(original)
    assert.equal(ui.userMessage, '予期しないエラーが発生しました。')
    assert.equal(ui.cause, original)
  })

  it('Error Translation は同期 throw / Promise rejection を変換し正常値と this を保つ', async () => {
    const receiver = { value: 2 }
    const original = new RangeError('private')
    const translate = UseCaseErrorTranslation(TravelPlanCreateUseCaseError.from)
    const sync = translate(function (n) { return this.value + n }, {})
    assert.equal(sync.call(receiver, 3), 5)
    const fail = translate(function () { throw original }, {})
    assert.throws(() => fail(), error => error instanceof TravelPlanCreateUseCaseError && error.cause === original)
    const asyncFail = translate(async function () { throw original }, {})
    await assert.rejects(asyncFail(), error => error instanceof TravelPlanCreateUseCaseError && error.cause === original)
    const asyncOk = translate(async function (n) { return this.value + n }, {})
    assert.equal(await asyncOk.call(receiver, 3), 5)
    const repo = RepositoryErrorTranslation(TravelPlanRepositoryError.from)(async function () { throw original }, {})
    await assert.rejects(repo(), error => error instanceof TravelPlanRepositoryError && error.cause === original)
  })

  it('cause chain と trace 抽出は循環しない', () => {
    const root = Object.assign(new Error('root'), { traceId: 'trace-root' })
    const outer = new Error('outer', { cause: root })
    root.cause = outer
    assert.deepEqual(Errors.causeChain(outer), [outer, root])
    assert.equal(Errors.extractTraceId(outer), 'trace-root')
    const cyclic = {}
    cyclic.cause = cyclic
    assert.equal(Errors.extractTraceId(cyclic), undefined)
  })
})
