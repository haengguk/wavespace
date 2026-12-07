import api from '../api/axios'

const cache = new Map()
const pending = new Map()

export const readCachedUserSummary = (userId) => cache.get(String(userId)) ?? null

// 같은 사용자는 세션 동안 한 번만 불러오고, 진행 중인 요청은 합친다.
export function loadUserSummary(userId) {
    const key = String(userId)
    if (cache.has(key)) return Promise.resolve(cache.get(key))
    if (pending.has(key)) return pending.get(key)

    const request = api.get(`/api/users/${userId}`)
        .then((response) => {
            cache.set(key, response.data)
            return response.data
        })
        .finally(() => pending.delete(key))
    pending.set(key, request)
    return request
}

// 팔로우 상태가 바뀌면 캐시된 요약도 맞춰 미리보기가 옛 값을 보이지 않게 함
export function patchCachedUserSummary(userId, patch) {
    const key = String(userId)
    if (cache.has(key)) cache.set(key, { ...cache.get(key), ...patch })
}

// 로그인·로그아웃이 바뀌면 followedByMe가 달라지므로 비움
export function clearUserSummaryCache() {
    cache.clear()
}
