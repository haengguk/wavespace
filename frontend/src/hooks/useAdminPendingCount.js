import { useEffect, useState } from 'react'
import { fetchAdminSummary } from '../api/admin'
import { useAuth } from '../context/authState'
import { logError } from '../utils/logError'

const POLL_INTERVAL_MS = 5 * 60_000
const CHANGED_EVENT = 'admin:reports-changed'

// 신고 처리 직후 내비 배지를 바로 다시 세게 하는 신호
export function announceReportsChanged() {
    window.dispatchEvent(new Event(CHANGED_EVENT))
}

// 관리자만 처리 대기 대상 수를 5분마다 조회. 숨겨진 탭에서는 멈추고 돌아오면 즉시 갱신, 403·401 뒤에는 중지
export default function useAdminPendingCount() {
    const { user } = useAuth()
    const ownerId = user?.role === 'ADMIN' ? user.id : null
    // 계정이 바뀌었을 때 이전 관리자 숫자 노출 방지를 위해 소유자와 함께 보관
    const [state, setState] = useState({ owner: null, count: 0 })

    useEffect(() => {
        if (ownerId == null) return undefined
        let timer = 0
        let stopped = false
        let disposed = false

        const stop = () => {
            window.clearInterval(timer)
            timer = 0
        }

        const fetchCount = () => {
            if (stopped) return
            fetchAdminSummary()
                .then((data) => {
                    if (!disposed) setState({ owner: ownerId, count: data.pendingTargets })
                })
                .catch((error) => {
                    const status = error.response?.status
                    if (status === 401 || status === 403) {
                        stopped = true
                        stop()
                        return
                    }
                    logError('Failed to fetch admin pending count', error)
                })
        }

        const start = () => {
            if (!timer) timer = window.setInterval(fetchCount, POLL_INTERVAL_MS)
        }

        const handleVisibility = () => {
            if (document.hidden) {
                stop()
                return
            }
            if (stopped) return
            fetchCount()
            start()
        }

        if (!document.hidden) {
            fetchCount()
            start()
        }
        document.addEventListener('visibilitychange', handleVisibility)
        window.addEventListener(CHANGED_EVENT, fetchCount)
        return () => {
            disposed = true
            stop()
            document.removeEventListener('visibilitychange', handleVisibility)
            window.removeEventListener(CHANGED_EVENT, fetchCount)
        }
    }, [ownerId])

    return state.owner === ownerId ? state.count : 0
}
