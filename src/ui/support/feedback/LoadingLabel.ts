/**
 * UI の Loading feedback vocabulary。取得・保存の文言だけを共有する。
 * Execution の lifecycle や複数 Operation の優先順位は caller が所有する。
 */
export const LoadingLabel = {
  TravelPlanFetch: '旅行プランを読み込んでいます…',
  TravelPlanSave:  '旅行プランを保存しています…',
} as const

export type LoadingLabel = typeof LoadingLabel[keyof typeof LoadingLabel]
