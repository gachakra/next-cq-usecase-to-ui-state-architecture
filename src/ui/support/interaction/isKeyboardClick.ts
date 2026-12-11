/**
 * Keyboard相当のclickを、単一のnative eventから判定する。
 * 非空のpointerTypeを持つmouse / touch / penは、detailが0でも除外する。
 * ATやprogrammatic clickも該当し得るため、物理Keyboardの使用を証明するAPIではない。
 * Focusの起点・移動先・時機はcallerが所有し、globalな入力状態は保持しない。
 */
export function isKeyboardClick(event: MouseEvent): boolean {

  const hasPointerOrigin = 'pointerType' in event && event.pointerType !== ''
  return event.detail === 0 && !hasPointerOrigin
}
