import { DomainInvariantError } from '@/contexts/TravelPlanner/shared/errors/DomainInvariantError'

/**
 * TravelPlan 固有の不変条件を識別する内部診断 code。
 * HTTP / browser に公開する Application Error Code とは異なる。
 */
export const TravelPlanInvariantErrorCode = {
  InvalidDestinationRegions: 'INVALID_TRAVEL_PLAN_DESTINATION_REGIONS',
  InvalidTitleLength:        'INVALID_TRAVEL_PLAN_TITLE_LENGTH',
} as const

export type TravelPlanInvariantErrorCode =
    typeof TravelPlanInvariantErrorCode[
        keyof typeof TravelPlanInvariantErrorCode
        ]

/**
 * Domain の違反 Code と診断 Message の対応。
 * Domain Entity は判断のみを行い、診断文言を重複して所有しない。
 */
const invariantMessages = {
  [TravelPlanInvariantErrorCode.InvalidDestinationRegions]:
        'A plan must have one or more distinct, known destination regions.',
  [TravelPlanInvariantErrorCode.InvalidTitleLength]:
        'Travel plan title must contain between 1 and 80 characters.',
} as const satisfies Record<TravelPlanInvariantErrorCode, string>

/**
 * TravelPlan とその Value Object の不変条件違反。
 *
 * Context 共通の DomainInvariantError と区別して具体的な Domain meaning を所有する。
 * 診断 Message は code により固定し、呼び出し側が誤った組合せを渡せないようにする。
 * Application / UI に安全な文言へ変換する責務は Concrete UseCaseError に残す。
 */
export class TravelPlanInvariantError extends DomainInvariantError {

  public declare readonly code: TravelPlanInvariantErrorCode

  public constructor(code: TravelPlanInvariantErrorCode) {
    super(code, invariantMessages[code])
  }
}
