const errorCode = {
  InvalidData:        'INVALID_TRAVEL_PLAN_DATA',
  NotFound:           'TRAVEL_PLAN_NOT_FOUND',
  InvalidInformation: 'INVALID_TRAVEL_PLAN_INFORMATION',
  InvalidTitle:       'INVALID_TITLE',
  Unavailable:        'TRAVEL_PLAN_UNAVAILABLE',
  Unexpected:         'UNEXPECTED',
} as const

/**
 * Create / Find が参照する Error の code / 文言定義。
 *
 * code / userMessage は browser-safe な固定値。message は内部診断用であり、UI 表示には使わない。
 * 後続 Operation で必要な場合は同じ意味の定義を共有する。
 * 原因の分類は各 Concrete UseCaseError.from()、cause / traceId は各 Error instance が所有する。
 * この定義自体は Error の生成・変換・通知を行わない。
 */
export const TravelPlanUseCaseErrorDefinitions = {
  InvalidData:           {
    code:        errorCode.InvalidData,
    message:     'The travel plan data could not be read safely.',
    userMessage: '旅行プランのデータを正しく読み込めませんでした。',
  },
  NotFound:              {
    code:        errorCode.NotFound,
    message:     'The requested travel plan does not exist.',
    userMessage: '対象の旅行プランが見つかりません。',
  },
  FindUnavailable:       {
    code:        errorCode.Unavailable,
    message:     'The travel plan service is unavailable.',
    userMessage: '現在、旅行プランを読み込めません。少し時間をおいてお試しください。',
  },
  FindUnexpected:        {
    code:        errorCode.Unexpected,
    message:     'Unexpected failure while getting a travel plan.',
    userMessage: '旅行プランの読み込みに失敗しました。',
  },
  InvalidTitle:          {
    code:        errorCode.InvalidTitle,
    message:     'The requested travel plan title is invalid.',
    userMessage: 'プラン名は1〜80文字で入力してください。',
  },
  InvalidInformation:    {
    code:        errorCode.InvalidInformation,
    message:     'The requested travel plan information is invalid.',
    userMessage: '旅行プランの入力内容を確認してください。',
  },
  CreateUnavailable:     {
    code:        errorCode.Unavailable,
    message:     'The travel plan service is unavailable.',
    userMessage: '現在、旅行プランを作成できません。少し時間をおいてお試しください。',
  },
  CreateUnexpected:      {
    code:        errorCode.Unexpected,
    message:     'Unexpected failure while creating a travel plan.',
    userMessage: '旅行プランの作成に失敗しました。',
  },
} as const
