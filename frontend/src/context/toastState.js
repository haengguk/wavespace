import { createContext, useContext } from 'react'

export const ToastContext = createContext(() => {})
export const ToastDismissContext = createContext(() => {})

// toast('문구', { action: { label: '다이어리 보기', to: '/profile', state: { tab: 'diary' } } })
// toast('문구', { tone: 'error', key: 'dig-judge' })는 줄을 서지 않고 같은 key의 알림을 바꿔 끼움
export const useToast = () => useContext(ToastContext)

// dismissToast('dig-judge'). 그 key의 알림만 걷음
export const useToastDismiss = () => useContext(ToastDismissContext)
