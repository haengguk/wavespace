// 액세스 토큰은 메모리에만 둠. 새로고침하면 사라지고 리프레시 쿠키로 다시 받음.
const LEGACY_KEYS = ['token', 'username']

let accessToken = null
let expiresAtMs = 0
// 비워질 때마다 올라가는 번호. 비운 뒤에 도착한 갱신 응답이 토큰을 되살리지 않도록 비교
let epoch = 0

export const getTokenEpoch = () => epoch

export const getAccessToken = () => accessToken

export const setAccessToken = (token, expiresInSeconds) => {
    accessToken = token
    expiresAtMs = Date.now() + expiresInSeconds * 1000
}

export const clearAccessToken = () => {
    accessToken = null
    expiresAtMs = 0
    epoch += 1
}

// 만료까지 남은 시간(ms). 토큰이 없으면 0
export const msUntilExpiry = () => (accessToken ? expiresAtMs - Date.now() : 0)

// 이전 방식(localStorage)으로 저장된 로그인 정보 정리
export const clearLegacyStorage = () => {
    try {
        LEGACY_KEYS.forEach((key) => localStorage.removeItem(key))
    } catch {
        // 저장소 접근이 막힌 환경은 정리할 것이 없음
    }
}
