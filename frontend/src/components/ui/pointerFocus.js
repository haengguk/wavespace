const NAV_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Tab', 'Enter', ' ']

// 세그먼트 묶음에 펼쳐 쓰는 처리기. 눌러서 고른 칸에는 초점 테두리를 그리지 않고 키보드로 옮길 때만 그림.
// 누른 칸에 초점이 남은 채 아무 키(캡처 단축키의 Shift 등)나 치면 브라우저가 :focus-visible을 켜므로 직접 표식을 둠(index.css [data-pointer-focus])
export const pointerFocusProps = {
    onPointerDown: ({ currentTarget }) => { currentTarget.dataset.pointerFocus = '' },
    onKeyDown: ({ key, currentTarget }) => {
        if (NAV_KEYS.includes(key)) delete currentTarget.dataset.pointerFocus
    },
    // 창만 바뀌었을 때(캡처 도구 등)는 초점이 그대로라 표식도 유지
    onBlur: ({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget) && !currentTarget.contains(document.activeElement)) delete currentTarget.dataset.pointerFocus
    },
}
