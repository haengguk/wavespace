const KEY = 'wavespace.recentSearches'
const MAX = 5

export function readRecentSearches() {
    try {
        const parsed = JSON.parse(localStorage.getItem(KEY) || '[]')
        return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string').slice(0, MAX) : []
    } catch {
        return []
    }
}

function write(list) {
    try {
        localStorage.setItem(KEY, JSON.stringify(list))
    } catch {
        // 저장소를 쓸 수 없어도 검색은 계속 동작해야 한다.
    }
    return list
}

// 같은 검색어는 맨 앞으로 옮기고 최대 개수만 남긴다.
export function addRecentSearch(term) {
    const trimmed = term.trim()
    if (!trimmed) return readRecentSearches()
    return write([trimmed, ...readRecentSearches().filter((item) => item !== trimmed)].slice(0, MAX))
}

// 로그아웃 때 이 기기에 남은 검색어 정리
export function clearRecentSearches() {
    try {
        localStorage.removeItem(KEY)
    } catch {
        // 저장소를 못 쓰면 남은 것도 없음
    }
}

export function removeRecentSearch(term) {
    return write(readRecentSearches().filter((item) => item !== term))
}
