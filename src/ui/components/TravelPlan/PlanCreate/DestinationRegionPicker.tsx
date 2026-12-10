'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { Region } from '@/contexts/TravelPlanner/kernel/Place/domain/entities/Region'
import type { RegionId } from '@/contexts/TravelPlanner/kernel/Place/domain/ids/RegionId'
import { RegionOption } from '@/contexts/TravelPlanner/kernel/Place/presentation/view-models/RegionOption'
import { focusAndReveal } from '@/ui/support/interaction/focusAndReveal'
import { isKeyboardClick } from '@/ui/support/interaction/isKeyboardClick'
import { RemoveItemButton } from './RemoveItemButton'
import styles from './DestinationRegionPicker.module.css'

interface DestinationRegionPickerProps {
  readonly selectedIds: readonly RegionId[]
  readonly onChange: (ids: RegionId[]) => void
  readonly disabled: boolean
}

interface OptionGesture {
  readonly pointerId: number
  readonly regionId: RegionId
  readonly x: number
  readonly y: number
  readonly scrollTop: number
  invalid: boolean
}

interface RemovalFocus {
  readonly removed: HTMLButtonElement
  readonly nextId: RegionId | undefined
}

/**
 * 選択済み地域は親の Form が所有する。検索語・展開・候補の操作状態だけを
 * Picker に閉じ、自由入力や候補の一時選択を保存対象にしない。
 */
export function DestinationRegionPicker({
  selectedIds,
  onChange,
  disabled,
}: DestinationRegionPickerProps) {


  /* ===== Local Interaction State / Refs ===== */

  const inputId = useId()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const removeButtons = useRef(new Map<RegionId, HTMLButtonElement>())
  const gesture = useRef<OptionGesture | undefined>(undefined)
  const composing = useRef(false)
  const removalFocus = useRef<RemovalFocus | undefined>(undefined)

  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<RegionId | undefined>(undefined)


  /* ===== View Model / Derived State ===== */

  const options = RegionOption.matching(search).filter(option => !selectedIds.includes(option.value))
  const expanded = open && !disabled
  const activeOption = expanded ? options.find(option => option.value === active) : undefined


  /* ===== Popup Operations ===== */

  function optionId(id: RegionId) {
    return listId + '-' + id
  }

  const close = useCallback(() => {
    setOpen(false)
    setActive(undefined)
    gesture.current = undefined
  }, [])


  /* ===== Synchronization / Reactions ===== */

  // Pointer で外へ移動する場合は、Focus が変化しない操作も含めて閉じる。
  useEffect(function closeOutsideSearch() {
    function outside(event: Event) {
      if (!searchRef.current?.contains(event.target as Node)) {
        close()
      }
    }

    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)

    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
    }
  }, [close])

  useLayoutEffect(function revealActiveOption() {
    const popup = popupRef.current
    const option = activeOption && document.getElementById(listId + '-' + activeOption.value)
    if (!popup || !option) {
      return
    }

    // listbox 内と外側の viewport の両方を調整する。Root の scroll-padding は
    // Sticky Header の実寸を反映する。候補へ Focus を移さず combobox を維持する。
    option.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }, [activeOption, listId])

  // 削除後の DOM が commit されてから Focus を移す。別の操作で Focus が
  // 移った場合や保存中は、古い削除操作の意図で Focus を奪わない。
  useLayoutEffect(function restoreRemovalFocus() {
    const intent = removalFocus.current
    removalFocus.current = undefined

    if (!intent || disabled || (document.activeElement !== document.body
        && document.activeElement !== intent.removed)) {
      return
    }

    const target = intent.nextId === undefined
        ? inputRef.current
        : removeButtons.current.get(intent.nextId)
    focusAndReveal(target)
  }, [selectedIds, disabled])


  /* ===== Keyboard / Selection Actions ===== */

  function select(id: RegionId) {
    if (disabled || !options.some(option => option.value === id)) {
      return
    }

    onChange([...selectedIds, id])
    inputRef.current?.focus({ preventScroll: true })
    setSearch('')
    close()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const isComposing = composing.current || event.nativeEvent.isComposing || event.keyCode === 229

    if (event.key === 'Enter') {
      if (!isComposing) {
        event.preventDefault()
        if (activeOption) {
          select(activeOption.value)
        }
      }
      // IME 自体の確定操作は妨げず、候補の確定としても扱わない。
      return
    }

    if (isComposing) {
      return
    }

    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape' && expanded) {
        event.preventDefault()
      }
      close()
      return
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }

    event.preventDefault()
    setOpen(true)
    if (options.length === 0) {
      return
    }

    const index = options.findIndex(option => option.value === activeOption?.value)
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const next = index === -1
        ? direction === 1 ? 0 : options.length - 1
        : (index + direction + options.length) % options.length
    setActive(options[next].value)
  }


  /* ===== Pointer Selection ===== */

  function beginGesture(event: PointerEvent<HTMLLIElement>, id: RegionId) {
    if (!event.isPrimary || event.button !== 0) {
      gesture.current = undefined
      return
    }

    gesture.current = {
      pointerId: event.pointerId,
      regionId: id,
      x: event.clientX,
      y: event.clientY,
      scrollTop: popupRef.current?.scrollTop ?? 0,
      invalid: false,
    }

    // Mouse は入力に Focus を残す。Touch/Pen の default action は
    // Scroll を許すために止めない。PointerDown 自体では選択しない。
    if (event.pointerType === 'mouse') {
      event.preventDefault()
    }
  }

  function trackGesture(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current
    if (current?.pointerId === event.pointerId
        && Math.hypot(event.clientX - current.x, event.clientY - current.y) > 8) {
      current.invalid = true
    }
  }

  function cancelGesture(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.pointerId === event.pointerId) {
      gesture.current.invalid = true
    }
  }

  function selectByClick(event: MouseEvent<HTMLLIElement>, id: RegionId) {
    const current = gesture.current
    gesture.current = undefined
    if (!isKeyboardClick(event.nativeEvent) && (!current || current.invalid
        || current.regionId !== id
        || current.scrollTop !== popupRef.current?.scrollTop)) {
      return
    }
    select(id)
  }


  /* ===== Removal Action ===== */

  function remove(event: MouseEvent<HTMLButtonElement>, id: RegionId) {
    if (disabled) {
      return
    }

    const index = selectedIds.indexOf(id)
    if (index < 0) {
      return
    }

    removalFocus.current = isKeyboardClick(event.nativeEvent)
        ? { removed: event.currentTarget, nextId: selectedIds[index + 1] ?? selectedIds[index - 1] }
        : undefined
    close()
    onChange(selectedIds.filter(selected => selected !== id))
  }


  /* ===== Render ===== */

  return (
      <div className={styles.picker}>
        <div className={styles.search} ref={searchRef}>
          <label htmlFor={inputId}>行き先の地域を検索</label>
          <input
              id={inputId}
              ref={inputRef}
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-haspopup="listbox"
              aria-expanded={expanded}
              aria-controls={expanded ? listId : undefined}
              aria-activedescendant={activeOption ? optionId(activeOption.value) : undefined}
              autoComplete="off"
              disabled={disabled}
              value={search}
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onBlur={event => {
                if (event.relatedTarget || !gesture.current) {
                  close()
                }
              }}
              onChange={event => {
                setSearch(event.target.value)
                setActive(undefined)
                setOpen(true)
              }}
              onCompositionStart={() => { composing.current = true }}
              onCompositionEnd={() => { composing.current = false }}
              onKeyDown={handleKeyDown}
          />
          {expanded && (
              <div
                  className={styles.popup}
                  ref={popupRef}
                  onPointerMove={trackGesture}
                  onPointerCancel={cancelGesture}
                  onScroll={() => {
                    if (gesture.current) {
                      gesture.current.invalid = true
                    }
                  }}
              >
                <ul id={listId} className={styles.options} role="listbox" aria-label="行き先の地域の候補">
                  {options.map(option => (
                      <li
                          id={optionId(option.value)}
                          key={option.value}
                          className={styles.option}
                          role="option"
                          aria-selected={option.value === activeOption?.value}
                          onPointerDown={event => beginGesture(event, option.value)}
                          onClick={event => selectByClick(event, option.value)}
                      >
                        {option.label}
                      </li>
                  ))}
                </ul>
                {options.length === 0 && (
                    <p className={styles.empty} role="status">
                      {selectedIds.length === Region.all.length
                          ? 'すべての地域を選択しました。'
                          : '一致する選択可能な地域がありません。'}
                    </p>
                )}
              </div>
          )}
        </div>
        <span className={styles.label}>選択した地域</span>
        {selectedIds.length === 0 ? (
            <p className={styles.emptySelection}>選択した地域はありません。</p>
        ) : (
            <ul className={styles.regions} aria-label="選択した地域" role="list">
              {selectedIds.map(id => (
                  <li className={styles.choice} key={id}>
                    <span>{Region.nameOf(id)}</span>
                    <RemoveItemButton
                        ref={node => {
                          if (node) {
                            removeButtons.current.set(id, node)
                          }
                          else {
                            removeButtons.current.delete(id)
                          }
                        }}
                        disabled={disabled}
                        label={Region.nameOf(id) + 'を行き先から削除'}
                        onClick={event => remove(event, id)}
                    />
                  </li>
              ))}
            </ul>
        )}
      </div>
  )
}
