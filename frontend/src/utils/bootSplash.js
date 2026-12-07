const FADE_MS = 300
const FONT_WAIT_MS = 400

// index.html 시작 화면을 흐리게 걷어 낸 뒤 제거. 여러 번 불러도 한 번만 동작.
// 첫 방문에 대체 글꼴로 그려졌다가 본 글꼴로 바뀌며 글자가 튀지 않도록 글꼴 로딩을 잠시 기다림
export function hideBootSplash() {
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
