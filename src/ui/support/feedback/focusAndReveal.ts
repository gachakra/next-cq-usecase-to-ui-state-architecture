export function focusAndReveal(target: HTMLElement | null | undefined): boolean {
  if (!target) {
    return false
  }

  target.focus({ preventScroll: true })
  if (document.activeElement !== target) {
    return false
  }

  // スクロール領域の scroll-padding を使い、表示に必要な分だけスクロールする。
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  return true
}
