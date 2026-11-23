'use client'

import { useServerInsertedHTML } from 'next/navigation'
import { type ReactNode, useState } from 'react'
import { IntersectingCirclesSpinner } from 'react-epic-spinners'
import { ServerStyleSheet, StyleSheetManager } from 'styled-components'
import styles from './travel-plan-loading.module.css'

function forwardSpinnerProp(prop: string) {
  return prop !== 'animationDuration' && prop !== 'circleSize'
}

function LoadingIndicator() {
  const [styleSheet] = useState(() => new ServerStyleSheet())

  // Spinner のスタイルをサーバーで生成し、初回 HTML に含める。
  useServerInsertedHTML(() => {
    const styleElements = styleSheet.getStyleElement()
    styleSheet.instance.clearTag()

    return <>{styleElements}</>
  })

  return (
      <div className={styles.indicator}>
        <div className={styles.spinner} aria-hidden="true">
          <StyleSheetManager
              sheet={typeof window === 'undefined'
                  ? styleSheet.instance
                  : undefined}
              shouldForwardProp={forwardSpinnerProp}
          >
            <IntersectingCirclesSpinner size={110} color="#ef659d"/>
          </StyleSheetManager>
        </div>
        <span>旅行プランを読み込んでいます…</span>
      </div>
  )
}

export function TravelPlanLoadingRegion({
  isPending,
  children,
}: {
  isPending: boolean
  children: ReactNode
}) {

  return (
      <div className={styles.region} data-pending={isPending}>
        <div aria-busy={isPending}>
          <div inert={isPending}>{children}</div>
        </div>
        <div className={isPending ? styles.overlay : undefined} role="status">
          {isPending && <LoadingIndicator/>}
        </div>
      </div>
  )
}
