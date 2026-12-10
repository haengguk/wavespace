// 열 때만 필요한 검색 팔레트는 첫 번들에서 분리. 한 번 받은 컴포넌트는 다음 열림부터 기다림 없이 사용
let loaded = null
let pending = null

export const loadedCommandPalette = () => loaded

export function loadCommandPalette() {
    if (loaded) return Promise.resolve(loaded)
    if (!pending) {
        pending = import('./CommandPalette').then(
            (mod) => {
                loaded = mod.default
                return loaded
            },
            (error) => {
                // 실패한 요청은 다음 열림에서 다시 받도록 비움
                pending = null
                throw error
            },
        )
    }
    return pending
}

export const preloadCommandPalette = () => {
    loadCommandPalette().catch(() => {})
}
