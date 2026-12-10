const STORAGE_KEY = 'mb-scroll-positions'
const MAX_ENTRIES = 50

const RESTORABLE_LOADS = new Set(['reload', 'back_forward'])

let positions = null

// 문서를 새로 열면 첫 기록의 key는 항상 'default'라 문서끼리 겹치지 않도록 주소까지 포함
export function scrollKeyOf({ key, pathname, search }) {
    return key === 'default' ? `default ${pathname}${search}` : key
}

// 모듈 평가 시점이 곧 문서를 연 시점이라 이때의 주소가 첫 기록의 주소
const initialKey = scrollKeyOf({ key: 'default', pathname: window.location.pathname, search: window.location.search })

const documentLoadType = () => {
    try {
        return performance.getEntriesByType('navigation')[0]?.type
    } catch {
        return undefined
    }
}

// 새로고침 뒤 뒤로 가기에도 쓰도록 세션 저장소와 함께 유지.
// 주소를 새로 열어 온 문서는 같은 주소의 예전 위치를 버려 첫 화면이 맨 위에서 시작
const load = () => {
    if (positions) return positions
    try {
        positions = JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {}
    } catch {
        positions = {}
    }
    if (!RESTORABLE_LOADS.has(documentLoadType())) delete positions[initialKey]
    return positions
}

export function readScroll(key) {
    return load()[key]
}

export function hasSavedScroll(key) {
    return readScroll(key) !== undefined
}

// 오래된 기록부터 지워 개수 제한. 최근 기록이 뒤로 가도록 지웠다가 다시 넣음
export function rememberScroll(key, y) {
    const map = load()
    delete map[key]
    map[key] = y
    const keys = Object.keys(map)
    keys.slice(0, Math.max(keys.length - MAX_ENTRIES, 0)).forEach((old) => delete map[old])
}

// 로그아웃 때 앞 사용자가 본 화면들의 위치 기록 정리
export function clearScrollPositions() {
    positions = {}
    try {
        sessionStorage.removeItem(STORAGE_KEY)
    } catch {
        // 저장소를 못 쓰면 메모리 기록만 비움
    }
}

export function persistScroll() {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(load()))
    } catch {
        // 저장소를 못 쓰면 새로고침 뒤 복원만 생략
    }
}
