import styles from './TravelPlanLoadingIndicator.module.css'

export function TravelPlanLoadingIndicator() {
  return (
      <div className={styles.indicator}>
        <div className={styles.spinner} aria-hidden="true">
          <div className={styles.circles}>
            <span/>
            <span/>
            <span/>
            <span/>
            <span/>
            <span/>
            <span/>
          </div>
        </div>
        <span className={styles.label}>旅行プランを読み込んでいます…</span>
      </div>
  )
}
