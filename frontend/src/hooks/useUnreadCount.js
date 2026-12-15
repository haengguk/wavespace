import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { logError } from '../utils/logError'

const POLL_INTERVAL_MS = 60_000
// 짧은 연속 라우트 이동마다 폴링이 반복되지 않도록 최소 간격 제한
const ROUTE_COOLDOWN_MS = 20_000
const READ_EVENT = 'notifications:read'

// 알림 화면이 read-all을 마친 직후 배지를 바로 0으로 내리는 신호
export function announceNotificationsRead() {
    window.dispatchEvent(new Event(READ_EVENT))
}

// 로그인 상태의 안 읽은 알림 수 폴링(60초). 탭 복귀·라우트 이동(쿨다운 적용) 시 갱신, 숨겨진 탭과 401 이후 중지
export default function useUnreadCount() {
    const { user } = useAuth()
    const username = user?.username ?? null
    const { pathname } = useLocation()
    // 이전 계정 숫자 노출 방지를 위해 소유자와 함께 보관
    const [state, setState] = useState({ owner: null, count: 0 })
    // 읽음 처리 이전에 보낸 요청의 늦은 응답이 배지를 되살리는 것 방지
    const generation = useRef(0)
    const lastFetchedAtRef = useRef(0)
    const fetchNowRef = useRef(null)

    useEffect(() => {
        if (!username) {
            fetchNowRef.current = null
            return undefined
        }
        let timer = 0
        let stopped = false
        let disposed = false

        const stop = () => {
            window.clearInterval(timer)
            timer = 0
        }

        const fetchCount = () => {
            if (stopped || disposed) return
            lastFetchedAtRef.current = Date.now()
            const issued = generation.current
            api.get('/api/notifications/unread-count', { background: true })
                .then((response) => {
                    if (disposed || issued !== generation.current) return
                    setState({ owner: username, count: response.data.count })
                })
                .catch((error) => {
                    if (error.response?.status === 401) {
                        stopped = true
                        stop()
                        return
                    }
                    logError('Failed to fetch unread notification count', error)
                })
        }

        fetchNowRef.current = fetchCount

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

        const handleRead = () => {
            generation.current += 1
            lastFetchedAtRef.current = Date.now()
            setState({ owner: username, count: 0 })
        }

        if (!document.hidden) {
            fetchCount()
            start()
        }
        document.addEventListener('visibilitychange', handleVisibility)
        window.addEventListener(READ_EVENT, handleRead)
        return () => {
            disposed = true
            fetchNowRef.current = null
            stop()
            document.removeEventListener('visibilitychange', handleVisibility)
            window.removeEventListener(READ_EVENT, handleRead)
        }
    }, [username])

    useEffect(() => {
        if (!username || document.hidden) return
        if (Date.now() - lastFetchedAtRef.current < ROUTE_COOLDOWN_MS) return
        fetchNowRef.current?.()
    }, [username, pathname])

    return state.owner === username ? state.count : 0
}
