const FADE_MS = 300
const FONT_WAIT_MS = 400
// 세션 복구나 초기 청크가 지연되어도 시작 화면이 영구 고착되지 않도록 상한 설정
const MAX_WAIT_MS = 4500

let fallbackTimer = 0

// main.jsx와 App이 모두 부르므로 이미 예약했거나 걷는 중이면 다시 예약하지 않음.
// 앱이 아무것도 그리지 못했으면(루트까지 무너진 예외) 빈 화면 대신 index.html의 실패 안내가 뜨도록 시작 화면 유지
export function scheduleBootSplashFallback() {
    if (fallbackTimer) return
    const splash = document.getElementById('boot-splash')
    if (!splash || splash.hasAttribute('data-hiding')) return
    fallbackTimer = window.setTimeout(() => {
        fallbackTimer = 0
        if (!document.getElementById('root')?.hasChildNodes()) return
        hideBootSplash()
    }, MAX_WAIT_MS)
}

// index.html 시작 화면을 흐리게 걷어 낸 뒤 제거. 여러 번 불러도 한 번만 동작.
// 첫 방문에 대체 글꼴로 그려졌다가 본 글꼴로 바뀌며 글자가 튀지 않도록 글꼴 로딩을 잠시 기다림
export function hideBootSplash() {
    if (fallbackTimer) {
        window.clearTimeout(fallbackTimer)
        fallbackTimer = 0
    }
    const splash = document.getElementById('boot-splash')
    if (!splash || splash.hasAttribute('data-hiding')) return
    splash.setAttribute('data-hiding', '')
    const fontsReady = document.fonts?.ready ?? Promise.resolve()
    const timeout = new Promise((resolve) => window.setTimeout(resolve, FONT_WAIT_MS))
    Promise.race([fontsReady, timeout]).then(() => fadeOut(splash))
}

function fadeOut(splash) {
    splash.setAttribute('data-hide', '')
    // 백그라운드 탭에서는 transitionend가 오지 않을 수 있어 시간 기준 제거
    window.setTimeout(() => splash.remove(), FADE_MS)
}
