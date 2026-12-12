import type { TravelPlan } from '../../domain/entities/TravelPlan'
import type { TravelPlanId } from '../../domain/ids/TravelPlanId'
import type { TravelPlanContent } from '../../domain/TravelPlanContent'
import type { TravelPlanRepository } from '../../domain/repositories/TravelPlanRepository'
import type { TravelPlanSummary } from '../../domain/TravelPlanSummary'
import { TravelPlanRepositoryError } from '../errors/TravelPlanRepositoryError'
import { TravelPlanMapper } from '../mappers/TravelPlanMapper'
import { TravelPlanCreateRequestSchema } from '../schemas/TravelPlanCreateRequestSchema'
import { TravelPlanResponseSchema } from '../schemas/TravelPlanResponseSchema'
import { TravelPlanSummaryListResponseSchema } from '../schemas/TravelPlanSummaryListResponseSchema'
import { RepositoryErrorTranslation } from '@/framework/error/RepositoryErrorTranslation'
import type { HttpApiClient } from '@/support/Http/HttpApiClient'
import { HttpMethod } from '@/support/Http/HttpMethod'
import { HttpResponseMapping } from '@/support/Http/HttpResponseMapping'

/**
 * TravelPlanRepository port を HTTP API で直接実現する Context Infrastructure adapter。
 * Domain と transport DTO の mapping、endpoint / method / schema の選択を所有し、
 * HTTP 実行と validation timing は HttpApiClient に任せる。
 */
export class TravelPlanHttpApi implements TravelPlanRepository {

  public constructor(private readonly apiClient: HttpApiClient) {}

  /**
   * 既存 Ne の読み取り projection と Query 中断理由を維持する。
   * Create 用 Error translation を Query に適用して abort reason を変えない。
   */
  public async list(signal?: AbortSignal): Promise<readonly TravelPlanSummary[]> {
    try {
      const response = await this.apiClient.request('/api/travel-plans', {
        method:         HttpMethod.Get,
        responseSchema: TravelPlanSummaryListResponseSchema,
        signal,
      })
      signal?.throwIfAborted()
      const plans = HttpResponseMapping.apply(response, (data: typeof response.data) =>
          data.map(plan => ({ ...plan, endDate: plan.endDate ?? undefined })))
      signal?.throwIfAborted()
      return plans
    }
    catch (error) {
      signal?.throwIfAborted()
      throw error
    }
  }

  /**
   * 基本情報のみの Find。既存 Response / Mapper を再利用する。
   * URL と応答の ID、予定期間の整合を検証し、Query 中断を Repository failure に変換しない。
   */
  public async find(id: TravelPlanId, signal?: AbortSignal): Promise<TravelPlan> {
    try {
      const response = await this.apiClient.request(`/api/travel-plans/${encodeURIComponent(id)}`, {
        method:         HttpMethod.Get,
        responseSchema: TravelPlanResponseSchema.refine(
            plan => plan.id === id && (plan.end_date === null || plan.start_date <= plan.end_date),
            'Expected the requested travel plan and a valid date range.',
        ),
        signal,
      })
      signal?.throwIfAborted()
      const plan = HttpResponseMapping.apply(response, TravelPlanMapper.toDomain)
      signal?.throwIfAborted()
      return plan
    }
    catch (error) {
      signal?.throwIfAborted()
      throw TravelPlanRepositoryError.from(error)
    }
  }

  /** ID を指定せず作成し、Server が発行した ID を含む response を Domain として返す。 */
  @RepositoryErrorTranslation(TravelPlanRepositoryError.from)
  public async create(content: TravelPlanContent): Promise<TravelPlan> {
    const response = await this.apiClient.request('/api/travel-plans', {
      body:           TravelPlanMapper.toCreateRequest(content),
      method:         HttpMethod.Post,
      requestSchema:  TravelPlanCreateRequestSchema,
      responseSchema: TravelPlanResponseSchema,
    })
    return HttpResponseMapping.apply(response, TravelPlanMapper.toDomain)
  }
}
