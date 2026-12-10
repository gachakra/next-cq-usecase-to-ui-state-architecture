import { createElement } from 'react'
import { toast, type Id } from 'react-toastify'
import { NotificationClose } from './NotificationClose'

/**
 * 成功通知は Shell の共有 Stack に発行し、画面遷移後もその通知自身の寿命を保つ。
 * Error の手動消去契約や呼出元画面の State は変更しない。
 */
export function notifySuccess(message: string): Id {
  return toast.success(message, {
    role:             'status',
    autoClose:        2500,
    closeOnClick:     true,
    pauseOnHover:     true,
    pauseOnFocusLoss: true,
    hideProgressBar:  false,
    closeButton:      ({ closeToast }) => createElement(NotificationClose, {
      closeToast,
      restoreFocus: () => false,
    }),
  })
}
