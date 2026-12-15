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

// 앞 사람이 숨긴 안내가 같은 기기의 다음 사람에게도 숨겨지지 않게 로그아웃 때 정리.
// 세션 힌트(sessionHint)의 옛 로그인 단서이기도 하나, 'out' 기록이 우선이라 지워도 판단 불변
export const clearEmailBannerHide = () => {
    try {
        localStorage.removeItem(KEY)
    } catch {
        // 저장소를 못 쓰면 남은 기록도 없음
    }
}
