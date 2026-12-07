const KEY = 'wavespace_email_banner_hidden_until'
const HIDE_MS = 7 * 24 * 60 * 60 * 1000

// 저장소를 못 쓰는 환경(사생활 보호 모드 등)에서는 숨김이 이번 방문에만 유지됨
export const isEmailBannerHidden = () => {
    try {
        return Number(localStorage.getItem(KEY)) > Date.now()
    } catch {
        return false
    }
}

export const hideEmailBanner = () => {
    try {
        localStorage.setItem(KEY, String(Date.now() + HIDE_MS))
    } catch {
        // 저장하지 못해도 이번 방문에서는 닫힌 상태 유지
    }
}
