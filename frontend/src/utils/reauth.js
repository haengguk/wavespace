import api from '../api/axios'
import { socialStartUrl } from './socialLogin'

// 소셜 재인증을 시작한 설정 칸. 제공자 화면에 다녀오면 화면 상태가 사라져 돌아올 칸을 따로 남김
export const REAUTH_SECTIONS = ['password', 'email', 'withdraw']
const SECTION_KEY = 'wavespace.reauthSection'

export const REAUTH_REQUIRED_MESSAGE = '본인 확인 시간이 지났습니다. 다시 확인해 주세요.'

export const isReauthRequired = (error) => (
    error?.response?.status === 403 && error.response.data?.code === 'REAUTH_REQUIRED'
)

// 응답이 심은 티켓 쿠키를 시작 요청이 싣고 감
export const startReauth = async (provider, section) => {
    await api.post('/api/users/me/reauth')
    try {
        sessionStorage.setItem(SECTION_KEY, section)
    } catch {
        // 저장소를 못 쓰는 브라우저는 돌아온 뒤 칸만 못 찾음
    }
    window.location.assign(socialStartUrl(provider, { intent: 'reauth' }))
}

export const readReauthSection = () => {
    try {
        const section = sessionStorage.getItem(SECTION_KEY)
        return REAUTH_SECTIONS.includes(section) ? section : null
    } catch {
        return null
    }
}

export const clearReauthSection = () => {
    try {
        sessionStorage.removeItem(SECTION_KEY)
    } catch {
        // 지우지 못해도 다음 결과를 읽을 때 덮어씀
    }
}

// 설정 화면으로 돌아온 ?reauth= 값. 알 수 없는 값은 실패로 봄
export const reauthResultOf = (value) => {
    if (!value) return null
    return value === 'ok' || value === 'mismatch' ? value : 'failed'
}

export const reauthErrorMessage = (result) => (
    result === 'mismatch'
        ? '이 계정에 연결된 것과 다른 소셜 계정으로 로그인했습니다. 연결된 계정으로 다시 확인해 주세요.'
        : '본인 확인을 마치지 못했습니다. 잠시 후 다시 시도해 주세요.'
)
