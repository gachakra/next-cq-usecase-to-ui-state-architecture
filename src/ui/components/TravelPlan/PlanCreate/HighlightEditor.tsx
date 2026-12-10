import { useId, useLayoutEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import { isKeyboardClick } from '@/ui/support/interaction/isKeyboardClick'
import { RemoveItemButton } from './RemoveItemButton'
import styles from './HighlightEditor.module.css'

interface HighlightEditorProps {
  readonly rowKeys: readonly number[]
  readonly values: readonly string[]
  readonly disabled: boolean
  readonly onAdd: () => void
  readonly onChange: (key: number, value: string) => void
  readonly onRemove: (key: number) => void
}

interface RemovalFocus {
  readonly removed: HTMLButtonElement
  readonly nextKey: number | undefined
}

/**
 * Highlight の行 identity は値とは独立。親が値と key の対応を所有し、
 * この Component は DOM 操作と削除後の Focus だけを扱う。
 */
export function HighlightEditor({
  rowKeys,
  values,
  disabled,
  onAdd,
  onChange,
  onRemove,
}: HighlightEditorProps) {


  /* ===== Local Removal Focus ===== */

  const id = useId()
  const addButton = useRef<HTMLButtonElement>(null)
  const removeButtons = useRef(new Map<number, HTMLButtonElement>())
  const removalFocus = useRef<RemovalFocus | undefined>(undefined)


  /* ===== Synchronization / Reactions ===== */

  useLayoutEffect(function restoreRemovalFocus() {
    const intent = removalFocus.current
    removalFocus.current = undefined

    if (!intent || disabled || (document.activeElement !== document.body
        && document.activeElement !== intent.removed)) {
      return
    }

    const target = intent.nextKey === undefined
        ? addButton.current
        : removeButtons.current.get(intent.nextKey)
    focusAndReveal(target)
  }, [rowKeys, disabled])


  /* ===== Actions ===== */

  function remove(event: MouseEvent<HTMLButtonElement>, key: number) {
    if (disabled) {
      return
    }

    const index = rowKeys.indexOf(key)
    if (index < 0) {
      return
    }

    removalFocus.current = isKeyboardClick(event.nativeEvent)
        ? { removed: event.currentTarget, nextKey: rowKeys[index + 1] ?? rowKeys[index - 1] }
        : undefined
    onRemove(key)
  }


  /* ===== Render ===== */

  return (
      <fieldset className={styles.highlights} disabled={disabled}>
        <legend>旅のハイライト</legend>
        {rowKeys.map((key, index) => (
            <div key={key} className={styles.row}>
              <div className={styles.field}>
                <label htmlFor={id + '-' + key}>ハイライト {index + 1}</label>
                <input
                    id={id + '-' + key}
                    type="text"
                    required
                    value={values[index]}
                    onChange={event => onChange(key, event.target.value)}
                />
              </div>
              <RemoveItemButton
                  ref={node => {
                    if (node) {
                      removeButtons.current.set(key, node)
                    }
                    else {
                      removeButtons.current.delete(key)
                    }
                  }}
                  label={`ハイライト ${index + 1} を削除`}
                  disabled={disabled}
                  onClick={event => remove(event, key)}
              />
            </div>
        ))}
        <button
            ref={addButton}
            className={styles.add}
            type="button"
            disabled={disabled}
            onClick={onAdd}
        >
          ハイライトを追加
        </button>
      </fieldset>
  )
}
