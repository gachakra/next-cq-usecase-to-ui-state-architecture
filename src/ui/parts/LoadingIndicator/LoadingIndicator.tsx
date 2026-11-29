import styles from './LoadingIndicator.module.css'

export function LoadingIndicator({ label }: { label: string }) {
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
        <span className={styles.label}>{label}</span>
      </div>
  )
}
