import { z } from 'zod'
import { HttpResponseMapping } from '@/support/Http/HttpResponseMapping'
import type { HttpResponseMeta } from '@/support/Http/HttpResponseMeta'
import type { WithMeta } from '@/support/Envelope/WithMeta'
import type { HttpApiClient } from '@/support/Http/HttpApiClient'
import { TravelPlanMapper } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/mappers/TravelPlanMapper'
import { TravelPlanResponseSchema } from '@/contexts/TravelPlanner/kernel/TravelPlan/infrastructure/schemas/TravelPlanResponseSchema'
import type { TravelPlan } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan'

export async function verifyMappingContract(client: HttpApiClient) {
  const response = await client.request('/plans', { responseSchema: TravelPlanResponseSchema })
  const plan: TravelPlan = HttpResponseMapping.apply(response, TravelPlanMapper.toDomain)
  const transformed = await client.request('/plans', { responseSchema: z.string().transform(value => ({ id: value })) })
  const id: string = HttpResponseMapping.apply(transformed, dto => dto.id)
  const maybe: string | undefined = HttpResponseMapping.apply(transformed, dto => dto.id || undefined)
  const array: string[] = HttpResponseMapping.apply(transformed, dto => [dto.id])
  const raw = await client.request('/plans')
  // @ts-expect-error 未検証 data を string と仮定できない。
  HttpResponseMapping.apply(raw, (value: string) => value)
  // @ts-expect-error response Data は Mapper から逆推論しない。
  HttpResponseMapping.apply(transformed, (value: number) => value)
  // @ts-expect-error async mapper を受理しない。
  HttpResponseMapping.apply(transformed, async dto => dto.id)
  // @ts-expect-error Promise return を受理しない。
  HttpResponseMapping.apply(transformed, dto => Promise.resolve(dto.id))
  // @ts-expect-error PromiseLike return を受理しない。
  HttpResponseMapping.apply(transformed, (dto): PromiseLike<string> => Promise.resolve(dto.id))
  // @ts-expect-error sync/Promise union を受理しない。
  HttpResponseMapping.apply(transformed, dto => dto.id ? dto.id : Promise.resolve(dto.id))
  // @ts-expect-error unknown に消去された return を受理しない。
  HttpResponseMapping.apply(transformed, (dto): unknown => Promise.resolve(dto.id))
  // @ts-expect-error void に消去された return を受理しない。
  HttpResponseMapping.apply(transformed, (): void => {})
  // @ts-expect-error JSON.parse の any return を受理しない。
  HttpResponseMapping.apply(transformed, dto => JSON.parse(dto.id))
  // @ts-expect-error traceId は必須。
  const missing: WithMeta<string, HttpResponseMeta> = { data: 'x', meta: {} }
  // @ts-expect-error 未検証の string を TraceId として受理しない。
  const invalid: WithMeta<string, HttpResponseMeta> = { data: 'x', meta: { traceId: 'unchecked' } }
  void [plan, id, maybe, array, missing, invalid]
}
