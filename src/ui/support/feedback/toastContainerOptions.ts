import type { ToastContainerProps } from 'react-toastify'
import styles from './Toast.module.css'

export const toastContainerOptions = {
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
