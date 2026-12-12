import type { WithMeta } from '@/support/Envelope/WithMeta'
import type { HttpResponseMeta } from '@/support/Http/HttpResponseMeta'
import { ApiResponseMappingError } from '@/support/Http/errors/ApiResponseMappingError'

/**
 * HTTP response とその同期変換の failure を相関付ける technical boundary。
 * Mapper の選択・実行時期・意味分類は Context が所有する。
 */
export const HttpResponseMapping = {

  /**
   * 同期 Mapper を一度実行し、成功時は metadata を含まない mapped value を返す。
   * throw は original cause と response trace を保持する technical Error にする。
   * 非同期 I/O、UseCase orchestration、独自 cancellation は扱わない。
   * 型制約は通常の Promise 戻り値等を拒否するが、widening / assertion による
   * 型消去まで保証しない。呼出元は同期処理に限定する。
   */
  apply<Data, Mapped>(
      response: WithMeta<Data, HttpResponseMeta>,
      mapper: ((data: NoInfer<Data>) => Mapped) &
          (void extends Mapped
              ? never
              : [Extract<Mapped, PromiseLike<unknown>>] extends [never]
                  ? unknown
                  : never),
  ): Mapped {
    try {
      return mapper(response.data)
    }
    catch (error) {
      throw new ApiResponseMappingError(error, response.meta.traceId)
    }
  },
} as const
