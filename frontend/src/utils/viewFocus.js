// 누른 단추가 사라지는 화면 전환 뒤 초점을 둘 자리. 스크롤은 부르는 쪽이 맞추므로 건드리지 않음

// 낭독기가 바뀐 화면의 제목을 읽음. 화면 이동 때의 h1처럼 고리는 그리지 않음
export function focusHeading(heading) {
    if (!heading) return
    heading.setAttribute('tabindex', '-1')
    heading.style.outline = 'none'
    heading.focus({ preventScroll: true })
}

// 다시 그려진 root 안에서 이름이 name으로 시작하는 단추에 초점. 없으면 false
export function focusButton(root, name) {
    const button = Array.from(root.querySelectorAll('button'))
        .find((el) => (el.getAttribute('aria-label') ?? el.textContent).startsWith(name))
    button?.focus({ preventScroll: true })
    return Boolean(button)
}
