import { createElement } from 'react'
import { toast, type Id } from 'react-toastify'
import { NotificationClose } from './NotificationClose'

type ErrorNoticeOptions = {
  restoreFocus: () => boolean
  activeNoticeId?: Id
  closeOnClick?: boolean
  canFocusOnReveal?: () => boolean
}

export function notifyError(message: string, options: ErrorNoticeOptions): Id {
  const { restoreFocus, activeNoticeId, closeOnClick, canFocusOnReveal } = options
  if (activeNoticeId !== undefined && toast.isActive(activeNoticeId)) {
    return activeNoticeId
  }

  return toast.error(message, {
    closeOnClick,
    closeButton: ({ closeToast }) => createElement(NotificationClose, {
      closeToast,
      restoreFocus,
      canFocusOnReveal,
    }),
  })
}
