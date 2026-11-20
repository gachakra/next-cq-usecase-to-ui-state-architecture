'use client'

import { useServerInsertedHTML } from 'next/navigation'
import { type Ref, useState } from 'react'
import { IntersectingCirclesSpinner } from 'react-epic-spinners'
import { ServerStyleSheet, StyleSheetManager } from 'styled-components'
import styles from './plan-list.module.css'

function forwardSpinnerProp(prop: string) {
  return prop !== 'animationDuration' && prop !== 'circleSize'
}

export function PlanListLoading({
  dialogRef,
  labelId,
}: {
  dialogRef: Ref<HTMLDivElement>
  labelId: string
}) {
  const [styleSheet] = useState(() => new ServerStyleSheet())

  // The library generates its styles at render time. Insert them into the initial HTML.
  useServerInsertedHTML(() => {
    const styleElements = styleSheet.getStyleElement()
    styleSheet.instance.clearTag()

    return <>{styleElements}</>
  })

  return (
      <div ref={dialogRef}
           className={styles.loadingOverlay}
           role="dialog"
           aria-modal="true"
           aria-labelledby={labelId}
           tabIndex={-1}
           onKeyDown={(event) => {
             if (event.key === 'Tab') {event.preventDefault()}
           }}
      >
        <div className={styles.loadingStatus} role="status">
          <div aria-hidden="true">
            <StyleSheetManager
                sheet={typeof window === 'undefined' ? styleSheet.instance : undefined}
                shouldForwardProp={forwardSpinnerProp}
            >
              <IntersectingCirclesSpinner size={110} color="#ef659d"/>
            </StyleSheetManager>
          </div>
          <span className={styles.loadingLabel} id={labelId}>
          旅行プランを読み込んでいます…
        </span>
        </div>
      </div>
  )
}
