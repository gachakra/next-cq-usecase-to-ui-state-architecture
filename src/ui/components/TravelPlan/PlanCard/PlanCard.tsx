import Image from 'next/image'
import Link from 'next/link'
import { RoutePath } from '@/ui/support/navigation/RoutePath'
import { planCover } from './planCover'
import styles from './PlanCard.module.css'
import type { TravelPlanSummary } from '@/contexts/TravelPlanner/kernel/TravelPlan/domain/TravelPlanSummary'

export function PlanCard({
  plan,
  eager,
  heading: Heading,
}: {
  plan: TravelPlanSummary
  eager: boolean
  heading: 'h2' | 'h3'
}) {

  return (
      <li className={styles.card}>
        <Image
            className={styles.cover}
            src={`/plan-list/${planCover(plan.visitNames)}`}
            width={480}
            height={288}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            unoptimized
        />
        <div>
          <div className={styles.cardHeading}>
            <Heading className={styles.cardTitle}>
              <Link
                  className={styles.cardLink}
                  href={RoutePath.travelPlanDetail(plan.id)}
                  prefetch={false}
              >
                {plan.title}
              </Link>
            </Heading>
            <span className={styles.badge}>{
              plan.ready
                  ? '準備完了'
                  : '下書き'
            }</span>
          </div>
          <p className={styles.dates}>
            <time dateTime={plan.startDate}>{plan.startDate}</time>
            {' — '}
            {plan.endDate === undefined
                ? <span>未定</span>
                : <time dateTime={plan.endDate}>{plan.endDate}</time>}
          </p>
          <p className={styles.regions}>{plan.regions.join('・')}</p>
        </div>
        <span className={styles.openCue} aria-hidden="true">
        プランを開く <span>›</span>
      </span>
      </li>
  )
}
