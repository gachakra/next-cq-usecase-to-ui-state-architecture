import { ZodError } from 'zod'
import type { z } from 'zod'

import type { WithMeta } from '@/support/Envelope/WithMeta'
import type { HttpResponseMeta } from '@/support/Http/HttpResponseMeta'
import type { HttpMethod } from '@/support/Http/HttpMethod'
import type { HttpApiTransportResponse } from '@/support/Http/HttpApiTransportResponse'
import { HttpErrors } from '@/support/Http/HttpErrors'
import { ApiRequestSchemaContractError } from '@/support/Http/errors/ApiRequestSchemaContractError'
import { ApiResponseSchemaContractError } from '@/support/Http/errors/ApiResponseSchemaContractError'
import { HttpApiError } from '@/support/Http/errors/HttpApiError'

/**
 * Promise-based HTTP transport の最小 contract。
 *
 * $fetch / ofetch 固有の型は transport adapter 側で閉じ、Client と Context API adapter は
 * URL、method、unknown request body と optional AbortSignal を共有する。
 * 正常 decode 時は Body と同じ応答の traceId を返し、Schema は選ばない。
 */
export type HttpApiTransport = (
    request: string,
    options: {
      readonly body?: unknown
      readonly method?: HttpMethod
      readonly signal?: AbortSignal
    },
) => Promise<HttpApiTransportResponse>

/**
 * requestSchema は body 入力を、responseSchema は外部 response を検証する。
 *
 * request body の入力型は schema.input、結果の data は response schema.output。
 * 未指定 responseSchema の data は unknown とし、Domain 型を推測しない。
 * headers / query を使う operation が生じたら、この公開 options から transport まで
 * 同時に通す。現時点では body のみを検証対象とする。
 */
export interface HttpApiRequestOptions<
    TRequestSchema extends z.ZodType | undefined = undefined,
    TResponseSchema extends z.ZodType | undefined = undefined,
> {

  readonly body?: TRequestSchema extends z.ZodType
      ? NoInfer<z.input<TRequestSchema>>
      : unknown

  readonly method?: HttpMethod

  /** Query 等の呼出元が所有する中断。Command へ自動的に導入しない。 */
  readonly signal?: AbortSignal

  readonly requestSchema?: TRequestSchema

  readonly responseSchema?: TResponseSchema
}

/**
 * HTTP communication と、その直前・直後の Zod validation を所有する technical boundary。
 *
 * Context が schema を選び、この Client が request body を parse した output を実際に
 * 送信する。応答 Body は unknown として受け取り、指定された schema の output を返す。
 * 正常結果は data と同じ応答の HttpResponseMeta を WithMeta として返す。
 * Schema failure にも応答の traceId を保持する。Mapping の選択・実行は Context に残す。
 * validation failure と transport failure は別の ApiError に正規化し、original
 * Error を cause に残す。Vue / Nuxt の reactive lifecycle は扱わない。
 */
export class HttpApiClient {

  public constructor(private readonly transport: HttpApiTransport) {}

  /**
   * request validation、transport、response validation をこの順序で実行する。
   * request violation 時は transport を呼ばない。
   * HTTP request を発行する操作なので、CQ UseCase の execute と区別して request と呼ぶ。
   */
  public async request<
      TRequestSchema extends z.ZodType | undefined = undefined,
      TResponseSchema extends z.ZodType | undefined = undefined,
  >(
      request: string,
      options: HttpApiRequestOptions<TRequestSchema, TResponseSchema> = {},
  ): Promise<WithMeta<
      TResponseSchema extends z.ZodType ? z.output<TResponseSchema> : unknown,
      HttpResponseMeta
  >> {

    options.signal?.throwIfAborted()
    const body = parseRequestBody(options.body, options.requestSchema)

    let response: HttpApiTransportResponse

    try {
      response = await this.transport(request, {
        body,
        method: options.method,
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      })
    }
    catch (error) {
      // Query の中断理由は HTTP failure と解釈しない。
      options.signal?.throwIfAborted()
      throw new HttpApiError(error, HttpErrors.extractStatus(error))
    }

    options.signal?.throwIfAborted()
    const data = parseResponse(response, options.responseSchema) as TResponseSchema extends z.ZodType
        ? z.output<TResponseSchema>
        : unknown

    return {
      data,
      meta: { traceId: response.traceId },
    }
  }
}

/**
 * requestSchema があれば、その parse output を transport body として返す。
 * contract 違反時は transport を呼ぶ前に technical Error へ変換する。
 */
function parseRequestBody(candidate: unknown, schema: z.ZodType | undefined): unknown {
  if (schema === undefined) {
    return candidate
  }

  try {
    return schema.parse(candidate)
  }
  catch (thrown) {
    throw thrown instanceof ZodError
        ? new ApiRequestSchemaContractError(thrown)
        : thrown
  }
}

/**
 * Body だけを検証し、schema がなければ Body 自体を返す。
 * ZodError instance と同一応答の traceId を保持し、HTTP failure と区別する。
 * 非 ZodError の callback 例外はそのまま伝える。
 */
function parseResponse(response: HttpApiTransportResponse, schema: z.ZodType | undefined): unknown {
  if (schema === undefined) {
    return response.body
  }

  try {
    return schema.parse(response.body)
  }
  catch (thrown) {
    throw thrown instanceof ZodError
        ? new ApiResponseSchemaContractError(thrown, response.traceId)
        : thrown
  }
}
