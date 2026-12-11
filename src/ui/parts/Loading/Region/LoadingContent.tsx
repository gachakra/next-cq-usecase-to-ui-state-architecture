import type { ReactNode } from 'react'

export type LoadingContentProps = {
  isPending: boolean
  children: ReactNode
}

/**
 * Loading 中の内容を表示したまま操作を抑止する。
 * Overlay の表示範囲や Execution State は所有しない。
 */
export function LoadingContent({ isPending, children }: LoadingContentProps) {
  return (
      <div aria-busy={isPending}>
        <div inert={isPending}>{children}</div>
      </div>
  )
}
