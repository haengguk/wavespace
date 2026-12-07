import { createContext, useContext } from 'react'

export const ToastContext = createContext(() => {})

// toast('문구', { action: { label: '다이어리 보기', to: '/profile', state: { tab: 'diary' } } })
export const useToast = () => useContext(ToastContext)
