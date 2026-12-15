import { reloadPage } from './reloadPage'

const CHUNK_RELOAD_KEY = 'mb-chunk-reload'
const CHUNK_ERROR_PATTERN = /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|is not a valid JavaScript MIME type|Unable to preload CSS/i

// 실패 문구는 브라우저마다 다르므로 Vite가 알린 오류는 문구와 상관없이 청크 오류로 기억.
// 마우스를 올려 미리 받다 실패한 경우도 이 이벤트가 오므로 여기서 새로고침하지 않고, 화면이 실제로 막힐 때 오류 경계가 판단
const preloadErrors = new WeakSet()
window.addEventListener('vite:preloadError', (event) => {
    if (event.payload instanceof Object) preloadErrors.add(event.payload)
})

export function isChunkLoadError(error) {
    if (!error) return false
    return preloadErrors.has(error) || error.name === 'ChunkLoadError' || CHUNK_ERROR_PATTERN.test(error.message || '')
}

// 같은 경로에서 한 번만 새로고침. 새로고침을 시작했으면 true
export function reloadOncePerPath() {
    try {
        const path = window.location.pathname
        if (window.sessionStorage.getItem(CHUNK_RELOAD_KEY) === path) return false
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, path)
        reloadPage()
        return true
    } catch {
        // sessionStorage 사용 불가 시 안내 화면으로 폴백
        return false
    }
}

// 다른 화면으로 옮겨 가면 기록을 지워, 탭을 열어 둔 채 다음 배포를 만나도 한 번은 새로고침.
// 새로고침은 같은 주소에서 다시 시작하므로 옮겨 가지 않는 한 되풀이되지 않음
export function forgetChunkReload() {
    try {
        window.sessionStorage.removeItem(CHUNK_RELOAD_KEY)
    } catch {
        // 저장소를 못 쓰면 남은 기록도 없음
    }
}
