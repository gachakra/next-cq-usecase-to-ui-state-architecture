import { Objects } from '@/support/Object/Objects'

/**
 * HTTP transport が投げた Error-like value の technical structure を読む utility。
 *
 * 特定 transport の Error 型を Context に漏らさず、HTTP status の意味付けも行わない。
 */
export const HttpErrors = {

  /**
   * transport Error の statusCode / status から HTTP status を抽出する。
   *
   * 外部からの値なので既知の HttpStatus 定数には限定しない。status がない場合や
   * number でない場合は undefined を返す。
   */
  extractStatus(error: unknown): number | undefined {
    if (!Objects.isRecord(error)) {
      return undefined
    }

    if (typeof error.statusCode === 'number') {
      return error.statusCode
    }

    return typeof error.status === 'number' ? error.status : undefined
  },
} as const
