'use client'

import { useSyncExternalStore } from 'react'
import { DateTimes } from '@/support/DateTime/DateTimes'
import { TokyoYmdFormatter } from './formatters/TokyoYmdFormatter'

const millisecondsPerMinute = 60_000

/**
 * 東京の現在暦日を browser clock から購読する。Query の完了時刻・Scope と独立。
 * SSR / 初回 hydration では未確定（undefined）。Detail は client で取得を開始するため
 * 未取得時の期間ラベルは空のまま。時刻を query key や UseCase に含めない。
 * 日付が同じなら snapshot は同じ文字列であり、分ごとの描画を強制しない。
 */
export function useTodayYmd(): string | undefined {
  return useSyncExternalStore(subscribeToday, readToday, () => undefined)
}

function readToday(): string {
  return DateTimes.formatYmd(new Date(), TokyoYmdFormatter)
}

function subscribeToday(notify: () => void): () => void {
  let timer: number | undefined

  function updateToday() {
    window.clearTimeout(timer)
    notify()
    timer = window.setTimeout(updateToday, millisecondsPerMinute - Date.now() % millisecondsPerMinute)
  }

  updateToday()
  document.addEventListener('visibilitychange', updateToday)
  window.addEventListener('pageshow', updateToday)

  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', updateToday)
    window.removeEventListener('pageshow', updateToday)
  }
}
