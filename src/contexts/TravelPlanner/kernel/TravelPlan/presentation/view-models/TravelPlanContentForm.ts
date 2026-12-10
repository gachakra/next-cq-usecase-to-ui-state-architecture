import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import type { TravelPlan } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/entities/TravelPlan'
import { formatDestinationRegions } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/converters/formatDestinationRegions'
import { TravelPlanContentFormValidation } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/validations/TravelPlanContentFormValidation'
import type { TravelPlanInput } from '@/contexts/TravelPlanner/kernel/TravelPlan/usecases/dto/TravelPlanInput'
import { DateTimes } from '@/support/DateTime/DateTimes'
import { Strings } from '@/support/String/Strings'

/**
 * Create が local に所有する、6つの基本項目の未保存入力。
 * Transport DTO / Domain Content / persisted Draft とは独立する。Visit は後続 Slice の対象。
 * endDate と description は値が未定でも空文字の入力欄として構築する。
 */
export interface TravelPlanContentForm {

  title: string

  destinationRegionIds: RegionId[]

  startDate: string

  endDate: string

  description: string

  highlights: string[]

  // Deferred: Visit Vertical Slice で復元する候補。
  // visits: TravelPlanVisitInput[]
}

/**
 * Content Form の blank / 取得値からの生成・Application 入力への変換・日付調整を所有する。
 * 編集・保存の operation availability は Page が Execution lifecycle と組み合わせて判断する。
 */
export const TravelPlanContentForm = {
  /**
   * 取得待ちの blank Form や、TOP で選択された地域から始める Create Form を生成する。
   * Form の存在は編集元 data の取得成功を意味しない。Collection は呼び出しごとに生成し、
   * 別の編集画面や SSR request と未保存入力を共有しない。
   */
  new(destinationRegionIds: readonly RegionId[] = []): TravelPlanContentForm {
    return {
      title:                TravelPlanContentForm.initialTitle(destinationRegionIds),
      destinationRegionIds: [...destinationRegionIds],
      startDate:            '',
      endDate:              '',
      description:          '',
      highlights:           [],
      // visits:               [],
    }
  },

  /** Create Form の初期値。入力済み title に適用するかの判断は Page が所有する。 */
  initialTitle(destinationRegionIds: readonly RegionId[]): string {

    const destination = formatDestinationRegions(destinationRegionIds)
    return destination ? `${destination}への旅` : ''
  },

  /**
   * optional な Domain source を、常に存在する編集用 Form representation へ正規化する。
   * source が undefined の場合は new() に委譲する。blank Form の生成は authoritative
   * source の取得成功や Save availability を意味しない。取得値がある場合も Collection の
   * 参照は共有せず、独立した未保存入力へ写す。逆転した日付も source のまま表示し、
   * 入力確定時の日付調整を取得時に暗黙実行しない。
   */
  fromPlan(plan: TravelPlan | undefined): TravelPlanContentForm {
    if (plan === undefined) {
      return TravelPlanContentForm.new()
    }

    return {
      title:                plan.title,
      destinationRegionIds: [...plan.destinationRegionIds],
      startDate:            plan.startDate,
      endDate:              plan.endDate ?? '',
      description:          plan.description ?? '',
      highlights:           [...plan.highlights],
      // visits:               plan.visits.map(visit => ({ id: visit.id, placeId: visit.placeId })),
    }
  },

  /**
   * Form content の Presentation-level validity を、独立した Validation policy へ委譲する。
   * 入力値は変更せず、日付の swap や取得・保存 lifecycle の判定も行わない。
   */
  isValid(form: TravelPlanContentForm): boolean {
    return TravelPlanContentFormValidation.isValid(form)
  },

  /**
   * 両日付が単体として有効で逆順のときだけ、開始日・終了日を交換した新しい Form を返す。
   *
   * 元の Form を mutate せず、他の field の値・参照は保持する。変更不要なら元の参照を返す。
   * 空欄・不正日付・同日・昇順では交換しない。他 field の validity は前提にしない。
   * 編集用の入力表現を整える操作として Form が所有し、日付の実在性は DateTimes、
   * 入力確定時に実行する timing は Page が所有する。
   * Page は連続した date input の編集を妨げず、Focus 離脱・送信などの確定境界で明示的に適用する。
   * fromPlan / isValid / toInput から暗黙には呼ばない。
   */
  orderDates(form: TravelPlanContentForm): TravelPlanContentForm {

    if (!DateTimes.isValidYmd(form.startDate)
        || !DateTimes.isValidYmd(form.endDate)
        || form.startDate <= form.endDate) {
      return form
    }

    return {
      ...form,
      startDate: form.endDate,
      endDate:   form.startDate,
    }
  },

  /**
   * Create 専用の入力。帰着日と description の空入力は own undefined に写す。
   * whitespace は一律 trim しない。
   */
  toInput(form: TravelPlanContentForm): TravelPlanInput {
    return {
      title:                form.title,
      destinationRegionIds: [...form.destinationRegionIds],
      startDate:            form.startDate,
      endDate:              Strings.toUndefinedIfEmpty(form.endDate),
      description:          Strings.toUndefinedIfEmpty(form.description),
      highlights:           [...form.highlights],
      // placeIdsToVisit:      form.visits.map(visit => visit.placeId),
    }
  },
} as const
