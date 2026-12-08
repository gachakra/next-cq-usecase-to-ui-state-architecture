import { validate, version } from 'uuid'

/**
 * UUID text の形式検証を行う domain-agnostic utility。
 *
 * 小文字 canonical UUID v7 のみを受理する。trim / case 補正、ID 発行、
 * Entity の存在確認や Brand の付与は行わない（各 Named Concept が所有する）。
 */
export const Uuids = {

  isCanonicalV7(value: unknown): value is string {
    return typeof value === 'string'
          && value.length === 36
          && value === value.toLowerCase()
          && validate(value)
          && version(value) === 7
  },
} as const
