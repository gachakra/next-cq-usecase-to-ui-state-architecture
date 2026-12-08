/** 公開 Demo の body サイズ制限。Content-Length を信用せず stream の実バイト数を制限する。 */
export const MaxTravelPlanCreateBodyBytes = 64 * 1024

export type TravelPlanCreateBody =
    | { readonly status: 'parsed', readonly value: unknown }
    | { readonly status: 'invalid' }
    | { readonly status: 'too-large' }

/** 不正 JSON と transport の容量制限を区別する。入力契約は Server Schema が所有する。 */
export async function readTravelPlanCreateBody(request: Request): Promise<TravelPlanCreateBody> {
  if (request.body === null) {
    return { status: 'invalid' }
  }

  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      size += value.byteLength
      if (size > MaxTravelPlanCreateBodyBytes) {
        // 不要な残りの stream を読み続けない。cancel の失敗も容量判定を変えない。
        void reader.cancel().catch(() => undefined)
        return { status: 'too-large' }
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
    const value: unknown = JSON.parse(text)
    return { status: 'parsed', value }
  }
  catch {
    return { status: 'invalid' }
  }
  finally {
    reader.releaseLock()
  }
}
