import { useEffect, useSyncExternalStore } from 'react'
import { fetchAdminSummary } from '../api/admin'
import { useAuth } from '../context/authState'
import { SESSION_CLEARED_EVENT } from '../utils/authChannel'
import { logError } from '../utils/logError'

const POLL_INTERVAL_MS = 5 * 60_000
const CHANGED_EVENT = 'admin:reports-changed'
const EMPTY = { owner: null, count: 0 }

// 메뉴바와 관리 화면이 같은 숫자를 쓰므로 요청·타이머는 모듈에 하나만 두고 사용처 수로 수명 관리
let snapshot = EMPTY
let poller = null
// 값을 비운 뒤 도착한 이전 응답이 숫자를 되살리지 않도록 비교하는 번호
let generation = 0
const listeners = new Set()

const publish = (next) => {
    snapshot = next
    listeners.forEach((listener) => listener())
}

const resetSnapshot = () => {
    generation += 1
    if (snapshot !== EMPTY) publish(EMPTY)
}

const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
}

const getSnapshot = () => snapshot

// 숨겨진 탭에서는 멈추고 돌아오면 즉시 갱신, 403·401 뒤에는 중지
function startPoller(ownerId) {
    let timer = 0
    let stopped = false

    const stopTimer = () => {
        window.clearInterval(timer)
        timer = 0
    }

    const fetchCount = () => {
        if (stopped) return
        const issued = generation
        fetchAdminSummary()
            .then((data) => {
                if (issued === generation && poller?.ownerId === ownerId) publish({ owner: ownerId, count: data.pendingTargets })
            })
            .catch((error) => {
                const status = error.response?.status
                if (status === 401 || status === 403) {
                    stopped = true
                    stopTimer()
                    return
                }
                logError('Failed to fetch admin pending count', error)
            })
    }

    const startTimer = () => {
        if (!timer) timer = window.setInterval(fetchCount, POLL_INTERVAL_MS)
    }

    const handleVisibility = () => {
        if (document.hidden) {
            stopTimer()
            return
        }
        if (stopped) return
        fetchCount()
        startTimer()
    }

    if (!document.hidden) {
        fetchCount()
        startTimer()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener(CHANGED_EVENT, fetchCount)

    return {
        ownerId,
        users: 0,
        dispose() {
            stopped = true
            stopTimer()
            document.removeEventListener('visibilitychange', handleVisibility)
            window.removeEventListener(CHANGED_EVENT, fetchCount)
        },
    }
}

function acquirePoller(ownerId) {
    if (poller?.ownerId !== ownerId) {
        poller?.dispose()
        resetSnapshot()
        poller = startPoller(ownerId)
    }
    const acquired = poller
    acquired.users += 1
    return () => {
        acquired.users -= 1
        if (acquired.users > 0 || poller !== acquired) return
        acquired.dispose()
        poller = null
        resetSnapshot()
    }
}

// 로그아웃 직후 다음 렌더 전까지도 이전 관리자 숫자가 남지 않도록 공용 값 비움
if (typeof window !== 'undefined') window.addEventListener(SESSION_CLEARED_EVENT, resetSnapshot)

// 신고 처리 직후 내비 배지를 바로 다시 세게 하는 신호
export function announceReportsChanged() {
    window.dispatchEvent(new Event(CHANGED_EVENT))
}

// 신고를 처리한 뒤 다시 불러올 다른 요약(신고 탭 요약 띠). 해제 함수 반환
export function subscribeReportsChanged(listener) {
    window.addEventListener(CHANGED_EVENT, listener)
    return () => window.removeEventListener(CHANGED_EVENT, listener)
}

// 관리자만 처리 대기 대상 수를 5분마다 조회. 여러 곳에서 불러도 요청은 한 번
export default function useAdminPendingCount() {
    const { user } = useAuth()
    const ownerId = user?.role === 'ADMIN' ? user.id : null
    const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

    useEffect(() => (ownerId == null ? undefined : acquirePoller(ownerId)), [ownerId])

    // 계정이 바뀌었을 때 이전 관리자 숫자 노출 방지
    return state.owner === ownerId ? state.count : 0
}
