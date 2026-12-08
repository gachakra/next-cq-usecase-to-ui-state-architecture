/**
 * HTTP request method の domain-agnostic constant set。
 */
export const HttpMethod = {
  Delete:  'DELETE',
  Get:     'GET',
  Head:    'HEAD',
  Options: 'OPTIONS',
  Patch:   'PATCH',
  Post:    'POST',
  Put:     'PUT',
} as const

/**
 * HttpMethod が取り得る値。
 */
export type HttpMethod =
    typeof HttpMethod[
        keyof typeof HttpMethod
        ]
