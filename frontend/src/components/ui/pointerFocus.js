const NAV_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Tab', 'Enter', ' ']
const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']
const TEXT_TYPES = ['text', 'search', 'email', 'password', 'url', 'tel', 'number']

// 마지막 입력. 'keyboard' 또는 포인터 종류('mouse'·'touch'·'pen'), 아직 없으면 null
let lastInput = null

const isTextField = (node) => Boolean(node) && (node.tagName === 'TEXTAREA' || node.isContentEditable || (node.tagName === 'INPUT' && TEXT_TYPES.includes(node.type)))

// 입력칸에 글을 쓰는 키. 초점을 옮기는 조작이 아니므로 마지막 입력으로 치지 않음.
// 손으로 누른 입력칸의 Enter는 휴대폰 화면 키보드의 완료 단추라 글쓰기에 포함
const isTyping = ({ key, target, ctrlKey, metaKey, altKey }) => {
    if (!isTextField(target) || ctrlKey || metaKey || altKey) return false
    if (key === 'Enter') return lastInput === 'touch'
    return key !== 'Tab' && key !== 'Escape'
}

if (typeof window !== 'undefined') {
    // 안쪽에서 전파를 막아도 놓치지 않도록 캡처 단계
    window.addEventListener('pointerdown', ({ pointerType }) => { lastInput = pointerType || 'mouse' }, true)
    window.addEventListener('keydown', (event) => {
        // 조합키만 누른 것(화면 캡처 단축키 등)은 제외
        if (!MODIFIER_KEYS.includes(event.key) && !isTyping(event)) lastInput = 'keyboard'
    }, true)
}

export const openedByPointer = () => lastInput !== null && lastInput !== 'keyboard'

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

// 대화상자와 입력 면용. 캡처 단계라 쓰는 쪽이 넘긴 onKeyDown·onPointerDown을 덮지 않고 함께 실행.
// 눌러도 단추에 초점을 주지 않는 Safari에서는 초점이 잠깐 창 밖으로 빠지므로 세그먼트와 달리 blur에는 표식 유지
export const dialogPointerFocusProps = {
    onPointerDownCapture: pointerFocusProps.onPointerDown,
    onKeyDownCapture: (event) => {
        if (!isTyping(event)) pointerFocusProps.onKeyDown(event)
    },
}

// 바깥 단추가 초점을 옮겨 주는 입력 면용(onFocus). 눌러서 옮겨 온 초점에는 테두리 없음, 키보드로 들어오면 그림
export const markPointerFocus = ({ currentTarget }) => {
    if (openedByPointer()) currentTarget.dataset.pointerFocus = ''
    else delete currentTarget.dataset.pointerFocus
}

// 그 자리에서 열리는 편집 폼용. 눌러서 연 폼은 처음 옮겨 준 초점에도 테두리 없음. 열릴 때 한 번만 정하도록 useState 초기값으로 사용
export const openedPointerFocusProps = () => ({ ...dialogPointerFocusProps, 'data-pointer-focus': openedByPointer() ? '' : undefined })
