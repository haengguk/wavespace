// 홈 별점 칸에서 '다른 곡'으로 넘긴 곡. 홈을 열 때마다 같은 곡이 먼저 뜨지 않도록 이 기기에서만 두 주 동안 기억
const KEY_PREFIX = 'wavespace_rate_skips:'
const KEEP_MS = 14 * 24 * 60 * 60 * 1000
const MAX_SKIPS = 100

// [곡 번호, 넘긴 시각] 목록. 오래된 것이 앞
function read(userId) {
    try {
        const entries = JSON.parse(localStorage.getItem(KEY_PREFIX + userId) ?? '[]')
        const since = Date.now() - KEEP_MS
        return Array.isArray(entries) ? entries.filter((entry) => Array.isArray(entry) && entry[1] > since) : []
    } catch {
        return []
    }
}

export const skippedSongs = (userId) => new Set(read(userId).map(([id]) => id))

export function rememberSkip(userId, trackId) {
    const entries = [...read(userId).filter(([id]) => id !== trackId), [trackId, Date.now()]].slice(-MAX_SKIPS)
    try {
        localStorage.setItem(KEY_PREFIX + userId, JSON.stringify(entries))
    } catch {
        // 저장하지 못하면 다음에 같은 곡이 다시 나올 뿐이라 그대로 진행
    }
}
