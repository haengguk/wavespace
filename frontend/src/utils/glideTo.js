// 같은 화면 안의 자리(id)로 부드럽게 이동. 키보드·화면 읽기도 이어서 읽도록 초점을 먼저 옮김
export function glideTo(id) {
    const target = document.getElementById(id)
    if (!target) return
    target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true, focusVisible: false })
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
}
