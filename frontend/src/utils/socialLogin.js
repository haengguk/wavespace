import { apiOrigin } from '../api/axios'

// 서버 registrationId 순서와 상관없이 화면에는 이 순서로 보임
export const PROVIDER_ORDER = ['google', 'naver', 'kakao']

export const PROVIDER_LABEL = {
    google: '구글',
    naver: '네이버',
    kakao: '카카오',
}

export const providerLabel = (provider) => PROVIDER_LABEL[provider] ?? '소셜'

// 알려진 제공자만 이 순서로 남김
export const sortProviders = (providers) => PROVIDER_ORDER.filter((name) => providers.includes(name))

// 브라우저가 이동하는 시작 주소. 로그인은 redirect, 계정 연결은 intent=link.
// 연결 티켓은 서버가 이 브라우저에 심은 쿠키로만 전달되고 주소에는 싣지 않음
export const socialStartUrl = (provider, { redirect, intent } = {}) => {
    const params = new URLSearchParams()
    if (intent) params.set('intent', intent)
    else if (redirect) params.set('redirect', redirect)
    const query = params.toString()
    return `${apiOrigin}/api/auth/oauth2/authorization/${provider}${query ? `?${query}` : ''}`
}

// 같은 사이트 안의 상대 경로만 허용. 서버도 걸러 주지만 화면에서도 한 번 더 확인
export const safeNextPath = (value) => (
    typeof value === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(value) ? value : '/'
)

export const OAUTH_ERROR_MESSAGE = {
    cancelled: '로그인을 취소했습니다.',
    failed: '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    suspended: '이용이 정지된 계정이라 로그인할 수 없습니다.',
}

// 알 수 없는 값은 실패 문구. 값이 없으면 빈 문자열
export const oauthErrorMessage = (code) => {
    if (!code) return ''
    return OAUTH_ERROR_MESSAGE[code] ?? OAUTH_ERROR_MESSAGE.failed
}

// 설정 화면으로 돌아온 연결 결과의 안내 문구
export const linkErrorMessage = (code) => {
    switch (code) {
        case 'invalid': return '연결 시간이 지났습니다. 다시 시도해 주세요.'
        case 'taken': return '이미 다른 계정에 연결된 소셜 계정입니다.'
        case 'already': return '이미 연결된 소셜 계정입니다.'
        case 'cancelled': return '연결을 취소했습니다.'
        default: return '연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
    }
}
