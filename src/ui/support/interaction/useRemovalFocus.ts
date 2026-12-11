'use client'

import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import type { MouseEvent } from 'react'
import { focusAndReveal } from './focusAndReveal'
import { isKeyboardClick } from './isKeyboardClick'

interface RemovalFocusIntent<Key> {
  readonly removed: HTMLButtonElement
  readonly nextKey: Key | undefined
}

/**
 * Keyboard 相当の削除操作に対して、次・前の item identity を一度だけ記録する。
 * 削除操作自体・item 順・最後の item 削除時の移動先は caller が所有する。
 * item list / disabled の commit 後に intent を消費し、別の Focus 操作や disabled
 * への切替があれば復帰しない。Pointer 由来の click は intent を生成しない。
 * caller は削除が受理される前に記録し、削除後に list identity を更新する。
 */
export function useRemovalFocus<Key>(
    keys: readonly Key[],
    disabled: boolean,
    resolveTarget: (nextKey: Key | undefined) => HTMLElement | null | undefined,
): (event: MouseEvent<HTMLButtonElement>, index: number) => void {

  const removalFocus = useRef<RemovalFocusIntent<Key> | undefined>(undefined)
  const resolveFocusTarget = useEffectEvent(resolveTarget)

  useLayoutEffect(function restoreRemovalFocus() {
    const intent = removalFocus.current
    removalFocus.current = undefined

    if (!intent || disabled || (document.activeElement !== document.body
        && document.activeElement !== intent.removed)) {
      return
    }

    focusAndReveal(resolveFocusTarget(intent.nextKey))
  }, [keys, disabled])

  return function rememberRemovalFocus(event: MouseEvent<HTMLButtonElement>, index: number): void {
    removalFocus.current = isKeyboardClick(event.nativeEvent)
        ? { removed: event.currentTarget, nextKey: keys[index + 1] ?? keys[index - 1] }
        : undefined
  }
}
