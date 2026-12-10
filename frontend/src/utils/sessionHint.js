// 이 기기의 직전 세션 확인 결과. 첫 화면이 세션 복구를 기다릴지만 정하고 권한 판단에는 쓰지 않음.
// 리프레시 쿠키는 API 도메인의 HttpOnly 쿠키라 화면에서 읽을 수 없어 따로 기록
const KEY = 'wavespace_session_hint'
const SIGNED_IN = 'in'
const SIGNED_OUT = 'out'
// 이 기록이 생기기 전 버전에서 로그인 사용자만 남기던 값. 배포 직후 첫 방문의 랜딩 깜빡임 완화용
const LEGACY_SIGNED_IN_KEYS = ['wavespace_home_tab', 'wavespace_email_banner_hidden_until']

let bootExpectation = null

const readHint = () => {
    try {
        const value = localStorage.getItem(KEY)
        if (value === SIGNED_IN) return true
        if (value === SIGNED_OUT) return false
        return LEGACY_SIGNED_IN_KEYS.some((key) => localStorage.getItem(key) != null)
    } catch {
        // 저장소를 못 쓰면 첫 방문과 같게 처리
        return false
    }
}

// 시작 시점 값으로 고정. 세션 복구가 끝난 뒤의 기록이 이번 방문의 화면 판단을 바꾸지 않음
export const expectsSession = () => {
    if (bootExpectation === null) bootExpectation = readHint()
    return bootExpectation
}

// 확정된 상태만 기록. 확인 중(loading)·서버 연결 실패(offline)는 직전 기록 유지
export const rememberSessionStatus = (status) => {
    const value = status === 'authenticated' ? SIGNED_IN : status === 'anonymous' ? SIGNED_OUT : null
    if (!value) return
    try {
        localStorage.setItem(KEY, value)
    } catch {
        // 기록하지 못하면 다음 방문도 첫 방문처럼 바로 그림
    }
}
