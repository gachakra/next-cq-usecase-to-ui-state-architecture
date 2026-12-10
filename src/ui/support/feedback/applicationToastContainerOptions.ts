import type { ToastContainerProps } from 'react-toastify'
import styles from './ApplicationToast.module.css'

export const applicationToastContainerOptions = {
  'aria-label':    '通知',
  className:       styles.container,
  toastClassName:  styles.toast,
  role:            'alert',
  position:        'top-right',
  autoClose:       false,
  newestOnTop:     true,
  draggable:       false,
  hideProgressBar: true,
} satisfies ToastContainerProps
