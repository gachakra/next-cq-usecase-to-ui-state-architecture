import type { PlanDetailOverview } from '@/contexts/TravelPlanner/kernel/TravelPlan/presentation/view-models/PlanDetailOverview'
import styles from './PlanDetail.module.css'

/**
 * 未取得の空構造と、取得済みの任意項目の未設定表示を区別する。
 * 文字列の trim、highlight の重複排除、並べ替えはしない。
 */
export function PlanDetails({ overview }: { overview: PlanDetailOverview | undefined }) {
  return (
      <article aria-labelledby="travel-plan-title">
        <div className={styles.detailHeading}>
          <span className={styles.eyebrow}>CURRENT JOURNEY</span>
          <span className={styles.statusPill}>{overview?.temporalLabel}</span>
        </div>
        <h2 className={styles.planTitle} id="travel-plan-title">{overview?.title}</h2>
        <p className={styles.destination}>{overview?.destination}</p>
        <dl className={styles.dates}>
          <div><dt>出発日</dt><dd>{overview?.startDate}</dd></div>
          <div><dt>帰着日</dt><dd>{overview?.endDate}</dd></div>
        </dl>
        <section className={styles.detailSection} aria-labelledby="travel-plan-description-title">
          <h3 id="travel-plan-description-title">旅程の補足説明</h3>
          {overview?.description !== undefined
              ? <p className={styles.description}>{overview.description}</p>
              : <p className={styles.empty}>{overview ? 'まだ説明はありません。' : undefined}</p>}
        </section>
        <section className={styles.detailSection} aria-labelledby="travel-plan-highlights-title">
          <h3 id="travel-plan-highlights-title">旅のハイライト</h3>
          {overview && overview.highlights.length > 0
              ? (
                  <ul className={styles.highlights}>
                    {overview.highlights.map((highlight, index) => (
                        <li key={index}>{highlight}</li>
                    ))}
                  </ul>
              )
              : <p className={styles.empty}>{overview ? 'ハイライトはまだありません。' : undefined}</p>}
        </section>
      </article>
  )
}
