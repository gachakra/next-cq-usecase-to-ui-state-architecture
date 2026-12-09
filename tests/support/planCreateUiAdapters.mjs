import { createElement } from 'react'

// PlanCreate Component Test の外部 UI boundary だけを代替する。
// Application / Execution は実装をそのまま使う。Router の実挙動や通知の寿命は検証しない。
export const adapters = { navigation: undefined, notice: undefined }
export function useRouter() {
  return { replace: path => adapters.navigation(path) }
}
export default function Link({ href, children, className }) {
  return createElement('a', { href, className }, children)
}
export const toast = {
  error: message => adapters.notice('error', message),
  success: message => adapters.notice('success', message),
}
