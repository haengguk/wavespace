import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api, { bootstrapSession, refreshSession } from '../api/axios'
import { AUTH_EXPIRED_EVENT, EMAIL_UNVERIFIED_EVENT, postAuthMessage, subscribeAuthMessages } from '../utils/authChannel'
import { clearAccessToken, clearLegacyStorage, setAccessToken } from '../utils/tokenStore'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { clearSearchResultsCache } from '../hooks/useSearchResults'
import { clearUserSummaryCache } from '../utils/userSummary'
import { AuthContext } from './authState'

const toUser = (data) => data?.user ?? null

const clearSessionCaches = () => {
    clearUserSummaryCache()
    clearSearchResultsCache()
    clearListSnapshots()
}

export const AuthProvider = ({ children }) => {
    const [state, setState] = useState({ status: 'loading', user: null, notice: null })
    const navigate = useNavigate()

    const applySession = useCallback((data) => {
        clearSessionCaches()
        setState({ status: 'authenticated', user: toUser(data), notice: null })
    }, [])

    // notice는 로그인 화면이 한 번 보여 줄 로그아웃 사유
    const clearSession = useCallback((notice = null) => {
        clearAccessToken()
        clearSessionCaches()
        setState({ status: 'anonymous', user: null, notice })
    }, [])

    // 시작할 때 쿠키로 세션을 복구. 쿠키가 없거나 거절되면 조용히 비로그인
    useEffect(() => {
        let active = true
        clearLegacyStorage()
        bootstrapSession()
            .then((data) => { if (active) applySession(data) })
            .catch(() => { if (active) setState({ status: 'anonymous', user: null, notice: null }) })
        return () => { active = false }
    }, [applySession])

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

    // 이름 변경처럼 세션은 그대로이고 사용자 정보만 바뀐 경우. 다른 탭은 다음 갱신 때 서버 값으로 맞춰짐
    const updateUser = useCallback((patch) => {
        clearUserSummaryCache()
        setState((prev) => (prev.user ? { ...prev, user: { ...prev.user, ...patch } } : prev))
    }, [])

    // 서버 폐기가 성공해야 이 기기도 비움. 실패하면 호출한 화면이 오류를 안내
    const logoutEverywhere = useCallback(async () => {
        await api.post('/api/users/me/sessions/revoke-all')
        clearSession()
        postAuthMessage('logout')
    }, [clearSession])

    const value = useMemo(() => ({
        user: state.user,
        status: state.status,
        notice: state.notice,
        loading: state.status === 'loading',
        login,
        logout,
        logoutEverywhere,
        updateUser,
        reloadUser,
    }), [state, login, logout, logoutEverywhere, updateUser, reloadUser])

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}
