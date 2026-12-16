import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { bootstrapSession, refreshSession } from '../api/axios'
import { AUTH_EXPIRED_EVENT, EMAIL_UNVERIFIED_EVENT, SESSION_CLEARED_EVENT, postAuthMessage, subscribeAuthMessages } from '../utils/authChannel'
import { clearAccessToken, clearLegacyStorage, setAccessToken } from '../utils/tokenStore'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { clearSearchResultsCache } from '../hooks/useSearchResults'
import { clearUserSummaryCache } from '../utils/userSummary'
import { clearRecentSearches } from '../utils/recentSearches'
import { clearScrollPositions } from '../utils/scrollPositions'
import { clearReauthSection } from '../utils/reauth'
import { clearEmailBannerHide } from '../utils/emailBannerStore'
import { expectsSession } from '../utils/sessionHint'
import { clearBoardFilters } from '../components/board/boardFilters'
import { clearMailWait } from '../components/auth/mailWaitStorage'
import { AuthContext } from './authState'

const toUser = (data) => data?.user ?? null

const RESTORE_RETRY_MS = [3000, 10000, 30000]
// 응답이 없거나(연결 끊김·시간 초과) 서버 오류면 세션 유무를 알 수 없는 상태. 401·403 같은 거절만 비로그인 확정
const isUnreachable = (error) => !error?.response || error.response.status >= 500

// 서버가 세션을 끝낸 거절(만료·폐기·이용 정지). 요청 횟수 제한이나 출처 거절은 세션이 남아 있을 수 있어 제외
const isSessionEnded = ({ response }) => response.status === 401 || response.data?.code === 'ACCOUNT_SUSPENDED'

const clearSessionCaches = () => {
    clearUserSummaryCache()
    clearSearchResultsCache()
    clearListSnapshots()
}

// 홈에서 고른 타임라인 탭(Dashboard, 기기 단위).
// 세션 힌트(sessionHint)의 옛 로그인 단서이기도 하나, 로그아웃 뒤에는 'out' 기록이 우선이라 지워도 판단 불변
const HOME_TAB_KEY = 'wavespace_home_tab'

const forgetHomeTab = () => {
    try {
        localStorage.removeItem(HOME_TAB_KEY)
    } catch {
        // 저장소를 못 쓰면 남은 기록도 없음
    }
}

// 공용 기기에서 다음 사람에게 앞 사용자의 흔적이 보이지 않도록 로그아웃·세션 만료 때만 정리
const clearDeviceTraces = () => {
    clearRecentSearches()
    clearBoardFilters()
    clearScrollPositions()
    clearReauthSection()
    forgetHomeTab()
    clearMailWait()
    clearEmailBannerHide()
}

export const AuthProvider = ({ children }) => {
    const [state, setState] = useState({ status: 'loading', user: null, notice: null })
    const navigate = useNavigate()
    // 이동할 때마다 바뀌는 함수라 인증 값에 직접 넣으면 구독하는 화면이 모두 다시 그려짐
    const navigateRef = useRef(navigate)
    // 로그인·로그아웃으로 상태가 정해지면 시작 시 세션 복구 재시도 중단. 늦게 온 복구 실패가 방금 한 로그인을 덮어쓰지 않게
    const settledRef = useRef(false)
    const retryRestoreRef = useRef(() => {})

    const applySession = useCallback((data) => {
        settledRef.current = true
        clearSessionCaches()
        setState({ status: 'authenticated', user: toUser(data), notice: null })
    }, [])

    // notice는 로그인 화면이 한 번 보여 줄 로그아웃 사유
    useEffect(() => {
        navigateRef.current = navigate
    }, [navigate])

    const clearSession = useCallback((notice = null) => {
        settledRef.current = true
        clearAccessToken()
        clearSessionCaches()
        clearDeviceTraces()
        setState({ status: 'anonymous', user: null, notice })
        window.dispatchEvent(new Event(SESSION_CLEARED_EVENT))
    }, [])

    // 시작할 때 쿠키로 세션을 복구. 쿠키가 없거나 거절되면 조용히 비로그인.
    // 서버에 닿지 못하면 비로그인으로 확정하지 않고 'offline'으로 두고 간격을 늘려 재시도, 연결 복구·탭 복귀 때는 바로 재시도
    useEffect(() => {
        let active = true
        let attempt = 0
        let timer
        clearLegacyStorage()

        const restore = () => {
            window.clearTimeout(timer)
            bootstrapSession()
                .then((data) => { if (active && !settledRef.current) applySession(data) })
                .catch((error) => {
                    if (!active || settledRef.current) return
                    if (!isUnreachable(error)) {
                        settledRef.current = true
                        // 닫아 둔 사이 세션이 끝난 기기. 로그인한 적 없는 기기의 기록은 유지
                        if (isSessionEnded(error) && expectsSession()) clearDeviceTraces()
                        setState({ status: 'anonymous', user: null, notice: null })
                        return
                    }
                    setState({ status: 'offline', user: null, notice: null })
                    // 숨긴 탭에서는 기다렸다가 다시 보일 때 visibilitychange로 재시도
                    timer = window.setTimeout(() => {
                        if (document.visibilityState !== 'hidden') restore()
                    }, RESTORE_RETRY_MS[Math.min(attempt, RESTORE_RETRY_MS.length - 1)])
                    attempt += 1
                })
        }
        const retryNow = () => {
            if (!active || settledRef.current || document.visibilityState === 'hidden') return
            attempt = 0
            restore()
        }

        retryRestoreRef.current = retryNow
        restore()
        window.addEventListener('online', retryNow)
        document.addEventListener('visibilitychange', retryNow)
        return () => {
            active = false
            window.clearTimeout(timer)
            window.removeEventListener('online', retryNow)
            document.removeEventListener('visibilitychange', retryNow)
        }
    }, [applySession])

    const retrySession = useCallback(() => retryRestoreRef.current(), [])

    // 요청 중 세션이 끝난 경우: 로그인 화면으로 보내되 돌아올 위치를 남김
    useEffect(() => {
        const handleExpiredSession = () => {
            clearSession()
            postAuthMessage('logout')

            const { pathname, search, hash } = window.location
            if (pathname !== '/login' && pathname !== '/signup') {
                navigate('/login', {
                    replace: true,
                    state: { from: { pathname, search, hash } },
                })
            }
        }

        window.addEventListener(AUTH_EXPIRED_EVENT, handleExpiredSession)
        return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpiredSession)
    }, [navigate, clearSession])

    // 이메일 인증처럼 세션은 그대로이고 계정 상태만 바뀐 경우 서버 값으로 맞춤. 바뀐 사용자 정보를 돌려줌
    const reloadUser = useCallback(async () => {
        const { data } = await api.get('/api/users/me', { background: true })
        const patch = {
            email: data.email,
            emailVerified: data.emailVerified,
            emailVerificationPending: data.emailVerificationPending,
            onboardingCompleted: data.onboardingCompleted,
        }
        setState((prev) => (prev.user ? { ...prev, user: { ...prev.user, ...patch } } : prev))
        return patch
    }, [])

    // 다른 탭의 로그인·로그아웃·이메일 인증 반영. 로그인은 공유된 쿠키로 이 탭도 갱신해 세션을 받음
    useEffect(() => subscribeAuthMessages((type) => {
        if (type === 'logout') {
            clearSession()
        } else if (type === 'login') {
            refreshSession().then(applySession).catch(() => {})
        } else if (type === 'email-verified') {
            reloadUser().catch(() => {})
        }
    }), [applySession, clearSession, reloadUser])

    // 서버와 화면의 인증 상태가 어긋난 경우(다른 기기에서 주소를 바꾼 경우 등) 서버 값으로 맞춤
    useEffect(() => {
        const handleUnverified = () => { reloadUser().catch(() => {}) }
        window.addEventListener(EMAIL_UNVERIFIED_EVENT, handleUnverified)
        return () => window.removeEventListener(EMAIL_UNVERIFIED_EVENT, handleUnverified)
    }, [reloadUser])

    // 로그인·가입 응답(AuthResponseDto)으로 상태를 채움
    const login = useCallback((data) => {
        setAccessToken(data.accessToken, data.expiresIn)
        applySession(data)
        postAuthMessage('login')
    }, [applySession])

    // 세션만 먼저 비면 보호 화면은 로그인 화면으로, 관리 화면은 404로 바뀌므로 첫 화면 이동과 같은 전환으로 묶음
    const leaveToHome = useCallback((clear) => {
        navigateRef.current('/', { replace: true })
        // 비동기 함수의 약속을 돌려주면 서버 응답까지 전환이 미뤄짐
        startTransition(() => { clear() })
    }, [])

    // 요청이 실패해도 이 기기의 상태는 비움
    const logout = useCallback(async (notice = null) => {
        clearSession(notice)
        postAuthMessage('logout')
        try {
            await api.post('/api/auth/logout')
        } catch {
            // 서버 쪽 폐기는 만료로 정리되므로 화면에서는 알리지 않음
        }
    }, [clearSession])

    const logoutToHome = useCallback(() => leaveToHome(logout), [leaveToHome, logout])

    // 이름 변경처럼 세션은 그대로이고 사용자 정보만 바뀐 경우. 다른 탭은 다음 갱신 때 서버 값으로 맞춰짐
    const updateUser = useCallback((patch) => {
        clearUserSummaryCache()
        setState((prev) => (prev.user ? { ...prev, user: { ...prev.user, ...patch } } : prev))
    }, [])

    // 서버 폐기가 성공해야 이 기기도 비움. 실패하면 호출한 화면이 오류를 안내
    const logoutEverywhere = useCallback(async () => {
        await api.post('/api/users/me/sessions/revoke-all')
        leaveToHome(clearSession)
        postAuthMessage('logout')
    }, [clearSession, leaveToHome])

    const value = useMemo(() => ({
        user: state.user,
        status: state.status,
        notice: state.notice,
        loading: state.status === 'loading',
        login,
        logout,
        logoutToHome,
        logoutEverywhere,
        updateUser,
        reloadUser,
        retrySession,
    }), [state, login, logout, logoutToHome, logoutEverywhere, updateUser, reloadUser, retrySession])

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}
