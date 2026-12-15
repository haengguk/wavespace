import axios, { CanceledError } from 'axios'
import { AUTH_EXPIRED_EVENT, EMAIL_UNVERIFIED_EVENT } from '../utils/authChannel'
import {
    clearAccessToken,
    getAccessToken,
    getTokenEpoch,
    msUntilExpiry,
    setAccessToken,
} from '../utils/tokenStore'
import { startActivity } from '../utils/pageActivity'
import { expectsSession } from '../utils/sessionHint'

// 환경변수에 등록된 백엔드 주소 사용. 끝 슬래시 정규화 뒤 /api 접미사 제거
const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api').trim().replace(/\/+$/, '')

const baseURL = rawBaseUrl.endsWith('/api')
    ? rawBaseUrl.slice(0, -4)
    : rawBaseUrl

// 브라우저가 직접 이동하는 주소(소셜 로그인 시작)의 출처. 개발 서버에서는 Vite 프록시를 거쳐 콜백과 같은 출처로 맞춤
export const apiOrigin = import.meta.env.DEV ? '' : baseURL

// 만료가 이 시간 안으로 다가오면 요청을 보내기 전에 먼저 갱신
const PRE_REFRESH_MS = 30_000
const DEFAULT_TIMEOUT_MS = 15_000
const REFRESH_TIMEOUT_MS = 6_000

const api = axios.create({
    baseURL,
    timeout: DEFAULT_TIMEOUT_MS,
    headers: {
        'Content-Type': 'application/json',
    },
})

const AUTH_PATH = '/api/auth/'
// 응답이 쿠키(리프레시·소셜 연결·재인증 티켓)를 심거나 지우는 경로. 교차 출처에서는 withCredentials가 있어야 브라우저가 반영
const COOKIE_PATHS = [AUTH_PATH, '/api/users/me/sessions/', '/api/users/me/identities/link-ticket', '/api/users/me/reauth']

const pathOf = (url = '') => url.replace(baseURL, '')
const isAuthEndpoint = (url) => pathOf(url).startsWith(AUTH_PATH)
const usesCookie = (url) => COOKIE_PATHS.some((prefix) => pathOf(url).startsWith(prefix))

let inflightRefresh = null
let bootstrap = null

// 동시에 여러 곳에서 불러도 갱신 요청은 하나만 나가고 모두 같은 결과를 기다림
export const refreshSession = () => {
    if (!inflightRefresh) {
        const epoch = getTokenEpoch()
        inflightRefresh = api.post(`${AUTH_PATH}refresh`, undefined, { timeout: REFRESH_TIMEOUT_MS })
            .then((response) => {
                // 갱신 도중 로그아웃했다면 토큰을 되살리지 않음
                if (epoch !== getTokenEpoch()) {
                    throw new Error('세션이 종료되었습니다.')
                }
                setAccessToken(response.data.accessToken, response.data.expiresIn)
                return response.data
            })
            .finally(() => { inflightRefresh = null })
    }
    return inflightRefresh
}

// 앱 시작 때 한 번. 끝나기 전에 나가는 일반 요청은 이 결과를 기다려 로그인 상태로 나감.
// 로그인한 적 없는 기기의 조회만 먼저 보내고 응답을 이 결과까지 붙잡아 둠(sentAhead)
export const bootstrapSession = () => {
    if (!bootstrap) {
        bootstrap = refreshSession().finally(() => { bootstrap = null })
    }
    return bootstrap
}

// 세션이 끝났음을 알리고 토큰을 비움. 로그인 상태였을 때만 알림
export const expireSession = () => {
    const hadSession = Boolean(getAccessToken())
    clearAccessToken()
    if (hadSession) {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
    }
}

const isGet = (config) => (config.method || 'get').toLowerCase() === 'get'

// 먼저 보낸 조회가 세션 확인 결과와 어긋나는지. 단서 없이 로그인 상태였으면 좋아요·내 별점이 빠진 응답이라 다시 보내야 함
const sentWithoutSession = async (config) => {
    if (!config?.sentAhead) return false
    await config.sentAhead.catch(() => {})
    config.sentAhead = null
    // 붙잡아 둔 사이 화면이 요청을 취소했으면 늦은 응답 대신 취소로
    if (config.signal?.aborted) throw new CanceledError(undefined, config)
    return Boolean(getAccessToken())
}

api.interceptors.request.use(async (config) => {
    if (usesCookie(config.url)) {
        config.withCredentials = true
    }
    // 인증 API는 토큰을 싣지 않고, 갱신 중인 요청이 스스로를 기다리는 교착도 피함
    if (isAuthEndpoint(config.url)) return config

    if (bootstrap) {
        if (isGet(config) && !getAccessToken() && !expectsSession()) config.sentAhead = bootstrap
        else await bootstrap.catch(() => {})
    }
    if (getAccessToken() && msUntilExpiry() < PRE_REFRESH_MS) {
        try {
            await refreshSession()
        } catch (error) {
            // 네트워크 오류는 기존 토큰으로 계속 시도하고, 쿠키가 거절된 경우만 세션 종료로 처리
            if (error.response?.status === 401) expireSession()
        }
    }

    const token = getAccessToken()
    if (token) {
        config.headers.Authorization = `Bearer ${token}`
    }
    return config
})

api.interceptors.response.use(
    async (response) => (await sentWithoutSession(response.config) ? api(response.config) : response),
    async (error) => {
        const { config, response } = error
        if (!axios.isCancel(error) && await sentWithoutSession(config)) return api(config)
        if (response?.status === 403 && response.data?.code === 'EMAIL_NOT_VERIFIED') {
            window.dispatchEvent(new Event(EMAIL_UNVERIFIED_EVENT))
            return Promise.reject(error)
        }
        if (response?.status !== 401 || !config || isAuthEndpoint(config.url) || !getAccessToken()) {
            return Promise.reject(error)
        }

        // 한 번 다시 보냈는데도 401이면 세션이 끝난 것
        if (config.authRetried) {
            expireSession()
            return Promise.reject(error)
        }
        config.authRetried = true

        try {
            await refreshSession()
        } catch (refreshError) {
            if (refreshError.response?.status === 401) expireSession()
            return Promise.reject(error)
        }

        config.headers.Authorization = `Bearer ${getAccessToken()}`
        return api(config)
    },
)

// 화면 내용을 받는 GET만 로딩 표시에 반영. background: true인 요청과 버튼에 자체 표시가 있는 변경 요청은 제외
// 401 뒤 같은 설정으로 다시 보낼 때는 이미 시작한 표시를 그대로 이어 씀
api.interceptors.request.use((config) => {
    if (isGet(config) && !config.background && !config.endActivity) {
        config.endActivity = startActivity()
    }
    return config
})

api.interceptors.response.use(
    (response) => {
        response.config?.endActivity?.()
        return response
    },
    (error) => {
        error.config?.endActivity?.()
        return Promise.reject(error)
    },
)

export default api
