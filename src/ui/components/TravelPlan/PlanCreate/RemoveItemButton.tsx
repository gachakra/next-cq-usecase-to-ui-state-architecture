import type { MouseEventHandler, Ref } from 'react'
import styles from './RemoveItemButton.module.css'

interface RemoveItemButtonProps {
  readonly label: string
  readonly disabled: boolean
  readonly ref?: Ref<HTMLButtonElement>
  readonly onClick: MouseEventHandler<HTMLButtonElement>
}

/**
 * Create の選択地域と Highlight に共通する削除操作の表示。
 * 削除対象・Focus 移動・編集 State の更新は呼出側が所有する。
 */
export function RemoveItemButton({
  label,
  disabled,
  ref,
  onClick,
}: RemoveItemButtonProps) {
  return (
      <button
          ref={ref}
          className={styles.remove}
          type="button"
          disabled={disabled}
          aria-label={label}
          title={label}
          onClick={onClick}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M18 6 6 18m0-12 12 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </button>
  )
}
