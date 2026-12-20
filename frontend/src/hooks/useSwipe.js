import { useEffect, useLayoutEffect, useRef } from 'react'

// 수치 출발점은 beUI Swipe Deck(MIT). 코드는 옮기지 않고 값만 사용
const MAX_THRESHOLD = 110
const THRESHOLD_RATIO = 0.3
const FLICK_VELOCITY = 600
const FLICK_DISTANCE = 30
const LOCK_DISTANCE = 8
const ROTATE_RATIO = 0.07
const MAX_ROTATE = 12
const LABEL_START = 0.15
const VELOCITY_WINDOW_MS = 100
const SETTLE_MS = 700
const INTERACTIVE = 'button, a, input, select, textarea, [role="slider"]'
// 퇴장 애니메이션(index.css의 .mb-dig-leave)이 카드 폭의 140%까지 나가는 거리와, 놓은 속도로 정한 시간의 범위
const LEAVE_DISTANCE = 1.4
const LEAVE_MIN_MS = 160
const LEAVE_MAX_MS = 260
// 출발 속도를 평균 속도의 0.7~1.3배로 제한. 아주 천천히 놓아도 멈칫하지 않고 세게 튕겨도 첫 프레임에 건너뛰지 않음
const LEAVE_SLOPE = [0.7, 1.3]
// 단추·키로 넘긴 퇴장(--mb-dur-3)의 시간과, 애니메이션이 없거나 끝 이벤트를 놓쳤을 때 카드를 치우기까지의 여유
const BUTTON_LEAVE_MS = 200
const LEAVE_GRACE_MS = 60

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 좁은 화면에서도 끝까지 끌지 않고 넘길 수 있도록 카드 폭의 30%까지 낮춤. 폭을 모르면 최대값
export const swipeThreshold = (width) => (width > 0 ? Math.min(MAX_THRESHOLD, width * THRESHOLD_RATIO) : MAX_THRESHOLD)

// 가로로 8px 넘게, 세로보다 많이 움직여야 카드 끌기. 세로가 먼저 넘으면 페이지 스크롤로 양보
export const dragAxis = (dx, dy) => {
    const ax = Math.abs(dx)
    const ay = Math.abs(dy)
    if (ax > LOCK_DISTANCE && ax > ay) return 'x'
    if (ay > LOCK_DISTANCE && ay >= ax) return 'y'
    return null
}

// 임계 거리를 넘었거나, 30px 이상 끌며 같은 방향으로 빠르게 튕겼으면 넘김
export const swipeDirection = (dx, velocity, threshold) => {
    const direction = dx > 0 ? 'right' : 'left'
    if (dx !== 0 && Math.abs(dx) >= threshold) return direction
    const flicked = Math.abs(velocity) >= FLICK_VELOCITY && Math.sign(velocity) === Math.sign(dx)
    return flicked && Math.abs(dx) >= FLICK_DISTANCE ? direction : null
}

export const swipeRotation = (dx) => clamp(dx * ROTATE_RATIO, -MAX_ROTATE, MAX_ROTATE)

// 살짝 건드렸을 때 깜빡이지 않도록 진행률 0.15부터 라벨 표시
export const labelOpacity = (progress) => clamp((progress - LABEL_START) / (1 - LABEL_START), 0, 1)

// 마지막 100ms 동안의 가로 속도(px/s)
export const releaseVelocity = (samples) => {
    const last = samples[samples.length - 1]
    if (!last) return 0
    const first = samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS) ?? last
    const elapsed = last.t - first.t
    return elapsed > 0 ? ((last.x - first.x) / elapsed) * 1000 : 0
}

// 뒤 카드 자리. 앞에서 몇 번째(depth)인지에 따라 아래로 내려가고 작아짐. 끄는 동안은 앞 카드를 끈 만큼 줄어든 소수
export const stackTransform = (depth) => `translateY(calc(var(--dig-stack) * ${depth})) scale(${1 - 0.05 * depth})`

// 놓은 속도를 이어받는 퇴장 시간과 곡선. 남은 거리를 그 속도로 가는 시간을 쓰고, 범위를 벗어나면 출발 속도만 맞춘 뒤 일정하게 가속·감속
export const leaveMotion = ({ x, velocity, width }) => {
    const remaining = width * LEAVE_DISTANCE - Math.abs(x)
    const speed = Math.max(velocity * Math.sign(x), 0) / 1000
    const duration = remaining > 0 && speed > 0 ? clamp(remaining / speed, LEAVE_MIN_MS, LEAVE_MAX_MS) : LEAVE_MAX_MS
    const slope = clamp(remaining > 0 ? (speed * duration) / remaining : 1, ...LEAVE_SLOPE)
    return {
        duration: Math.round(duration),
        easing: `cubic-bezier(0.333, ${(slope / 3).toFixed(3)}, 0.667, ${((1 + slope) / 3).toFixed(3)})`,
    }
}

// 떠나는 카드에 넘길 CSS 변수. from이 없으면(단추·키) index.css의 기본 시간과 곡선
export const leaveStyle = (from) => (from ? {
    '--leave-x': `${from.x}px`,
    '--leave-r': `${from.rotate}deg`,
    '--leave-ms': `${from.duration}ms`,
    '--leave-ease': from.easing,
} : {})

export const leaveTimeout = (from) => (from?.duration ?? BUTTON_LEAVE_MS) + LEAVE_GRACE_MS

const setOpacity = (node, value) => { if (node) node.style.opacity = value }

// 값이 바뀌는 요소에만 직접 씀. 묶음의 CSS 변수로 쓰면 카드 세 장의 모든 요소를 프레임마다 다시 계산
const writeDrag = ({ el, backs, stamps, threshold, dx }) => {
    const progress = Math.min(Math.abs(dx) / (threshold - LOCK_DISTANCE), 1)
    const label = labelOpacity(progress)
    el.style.transform = `translateX(${dx}px) rotate(${swipeRotation(dx)}deg)`
    backs.forEach((node) => { node.style.transform = stackTransform(Number(node.dataset.depth) - progress) })
    setOpacity(stamps.right, dx > 0 ? label : 0)
    setOpacity(stamps.left, dx < 0 ? label : 0)
}

// 끄느라 쓴 값을 그린 쪽이 정한 자리로 되돌림. 끄는 사이 카드가 바뀌었으면 바뀐 순서(data-depth)를 따름
const clearDrag = (root, { el, backs, stamps }) => {
    root.removeAttribute('data-dragging')
    for (const node of [el, ...backs]) {
        node.style.transform = node.dataset.depth ? stackTransform(Number(node.dataset.depth)) : ''
    }
    setOpacity(stamps.right, '')
    setOpacity(stamps.left, '')
}

/**
 * 앞 카드 가로 끌기. 끄는 동안의 위치·회전·라벨은 리렌더 없이 앞 카드와 그 안의 라벨([data-stamp]),
 * 묶음 요소(rootRef) 안의 뒤 카드([data-depth])에 직접 씀.
 * onSwipe(direction, { x, rotate, velocity, duration, easing })가 true를 돌려주면 넘긴 것으로 보고, 아니면 제자리로 복귀.
 * duration·easing은 놓은 속도를 이어받는 퇴장 시간(ms)과 곡선으로, leaveStyle에 그대로 넘겨 씀.
 * cardKey는 앞 카드를 가리키는 값. 돌려주는 처리 함수는 앞 카드 요소에 붙임
 */
export default function useSwipe(rootRef, { onSwipe, disabled = false, cardKey }) {
    const dragRef = useRef(null)
    const frameRef = useRef(0)
    const settleTimerRef = useRef(0)
    const suppressClickRef = useRef(false)
    const onSwipeRef = useRef(onSwipe)

    useEffect(() => {
        onSwipeRef.current = onSwipe
    })

    useEffect(() => () => {
        window.cancelAnimationFrame(frameRef.current)
        window.clearTimeout(settleTimerRef.current)
    }, [])

    // 끄는 사이 단추·키보드로 앞 카드가 바뀌면 끌기를 그만둠. 손을 놓는 이벤트가 옛 카드로 가 다음 끌기가 막히는 일 방지
    useLayoutEffect(() => {
        const drag = dragRef.current
        if (!drag) return
        dragRef.current = null
        window.cancelAnimationFrame(frameRef.current)
        if (drag.axis === 'x' && rootRef.current) clearDrag(rootRef.current, drag)
    }, [cardKey, rootRef])

    const settle = (root, drag) => {
        clearDrag(root, drag)
        // 동작 줄이기에서는 CSS가 전환을 끄므로 즉시 제자리
        root.setAttribute('data-settling', '')
        window.clearTimeout(settleTimerRef.current)
        settleTimerRef.current = window.setTimeout(() => root.removeAttribute('data-settling'), SETTLE_MS)
    }

    const finish = (event, cancelled) => {
        const drag = dragRef.current
        if (!drag || event.pointerId !== drag.id) return
        dragRef.current = null
        window.cancelAnimationFrame(frameRef.current)
        const root = rootRef.current
        if (drag.axis !== 'x' || !root) return
        // 끌기 뒤 이어지는 클릭은 제목 링크 등으로 새지 않게 한 번만 막음
        suppressClickRef.current = true
        window.setTimeout(() => { suppressClickRef.current = false }, 0)
        if (cancelled) {
            settle(root, drag)
            return
        }
        const moved = event.clientX - drag.x0
        const dx = moved - drag.slack
        drag.samples.push({ x: event.clientX, t: event.timeStamp })
        const velocity = releaseVelocity(drag.samples)
        const direction = swipeDirection(moved, velocity, drag.threshold)
        // iOS 자동재생은 사용자 입력 처리 안에서만 허용되므로 다음 곡 재생까지 이 핸들러 안에서 동기 호출
        const from = { x: dx, rotate: swipeRotation(dx), velocity, ...leaveMotion({ x: dx, velocity, width: drag.width }) }
        const accepted = direction ? onSwipeRef.current?.(direction, from) : false
        if (accepted) clearDrag(root, drag)
        else settle(root, drag)
    }

    return {
        onPointerDown: (event) => {
            if (disabled || dragRef.current) return
            if (event.pointerType === 'mouse' && event.button !== 0) return
            if (event.target.closest?.(INTERACTIVE)) return
            const root = rootRef.current
            if (!root) return
            window.clearTimeout(settleTimerRef.current)
            root.removeAttribute('data-settling')
            suppressClickRef.current = false
            const { width } = event.currentTarget.getBoundingClientRect()
            dragRef.current = {
                id: event.pointerId,
                x0: event.clientX,
                y0: event.clientY,
                axis: null,
                dx: 0,
                el: event.currentTarget,
                width,
                threshold: swipeThreshold(width),
                samples: [{ x: event.clientX, t: event.timeStamp }],
            }
        },
        onPointerMove: (event) => {
            const drag = dragRef.current
            const root = rootRef.current
            if (!drag || event.pointerId !== drag.id || !root) return
            const moved = event.clientX - drag.x0
            if (!drag.axis) {
                drag.axis = dragAxis(moved, event.clientY - drag.y0)
                if (drag.axis === 'y') {
                    dragRef.current = null
                    return
                }
                if (!drag.axis) return
                // 방향을 정하느라 움직인 거리만큼 덜 따라감. 멈춰 있던 카드가 한 번에 8px 건너뛰는 것 방지
                drag.slack = Math.sign(moved) * LOCK_DISTANCE
                // 이미 놓인 포인터면 잡기가 실패해도 끌기는 이어감
                try {
                    drag.el.setPointerCapture?.(drag.id)
                } catch {
                    // 잡지 못해도 카드 위에서 움직이는 동안은 이벤트가 옴
                }
                drag.backs = [...root.querySelectorAll('[data-depth]')]
                drag.stamps = {
                    right: drag.el.querySelector('[data-stamp="right"]'),
                    left: drag.el.querySelector('[data-stamp="left"]'),
                }
                root.setAttribute('data-dragging', '')
                window.getSelection?.()?.removeAllRanges()
            }
            drag.dx = moved - drag.slack
            drag.samples.push({ x: event.clientX, t: event.timeStamp })
            if (drag.samples.length > 8) drag.samples.shift()
            window.cancelAnimationFrame(frameRef.current)
            frameRef.current = window.requestAnimationFrame(() => writeDrag(drag))
        },
        onPointerUp: (event) => finish(event, false),
        onPointerCancel: (event) => finish(event, true),
        onClickCapture: (event) => {
            if (!suppressClickRef.current) return
            suppressClickRef.current = false
            event.preventDefault()
            event.stopPropagation()
        },
        // 커버 이미지의 기본 끌어 놓기가 포인터 이벤트를 끊지 않게 막음
        onDragStart: (event) => event.preventDefault(),
    }
}
