import { createElement } from 'react'
import { toast, type Id } from 'react-toastify'
import { NotificationClose } from './NotificationClose'

type ErrorNoticeOptions = {
  restoreFocus: () => boolean
  activeNoticeId?: Id
  closeOnClick?: boolean
  canFocusOnReveal?: () => boolean
}

/**
 * UI の通知発行に関する共通 API。React-Toastify への適応と通知ごとの
 * 表示・消去 Policy を所有する。UseCase / Execution や画面 State は所有しない。
 * Shell の共有 Container に発行し、画面遷移だけで通知を破棄しない。
 * 独自の通知 State や Provider を導入しない。
 */
export const Toast = {

  /**
   * 成功通知は Shell の共有 Stack に発行し、画面遷移後もその通知自身の寿命を保つ。
   * Error の手動消去契約や呼出元画面の State は変更しない。
   */
  success(message: string): Id {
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
  },

  /**
   * 失敗通知を発行する。既存の active notice が指定された場合だけ再利用し、
   * 通知の identity / lifecycle は library に委ねる。
   * Focus の復帰先と復帰可否は caller が所有する。
   */
  error(message: string, options: ErrorNoticeOptions): Id {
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
  },
} as const
