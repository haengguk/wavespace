export const SORT_ITEMS = [
    { key: 'latest', label: '최신', param: 'createdAt,desc' },
    { key: 'popular', label: '인기', param: 'likeCount,desc&sort=createdAt,desc' },
]

export const SORT_STORAGE_KEY = 'board_sort'

const readSaved = (storageKey, items, fallback) => {
    try {
        const saved = sessionStorage.getItem(storageKey)
        return items.some((item) => item.key === saved) ? saved : fallback
    } catch {
        return fallback
    }
}

export const readSavedSort = () => readSaved(SORT_STORAGE_KEY, SORT_ITEMS, 'latest')

export const clearBoardFilters = () => {
    try {
        sessionStorage.removeItem(SORT_STORAGE_KEY)
    } catch {
        // 저장소를 못 쓰면 남은 것도 없음
    }
}

export const saveBoardFilter = (storageKey, value) => {
    try {
        sessionStorage.setItem(storageKey, value)
    } catch {
        // 저장하지 못해도 필터 동작에는 영향이 없다.
    }
}
