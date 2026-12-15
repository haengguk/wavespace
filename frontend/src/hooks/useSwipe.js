import { useEffect, useRef } from 'react'

// 수치 출발점은 beUI Swipe Deck(MIT). 코드는 옮기지 않고 값만 사용
const MAX_THRESHOLD = 110
const THRESHOLD_RATIO = 0.3
const FLICK_VELOCITY = 600
const FLICK_DISTANCE = 30
const LOCK_DISTANCE = 8
const ROTATE_RATIO = 0.07
const MAX_ROTATE = 12
const LABEL_START = 0.25
const VELOCITY_WINDOW_MS = 100
const SETTLE_MS = 700
const INTERACTIVE = 'button, a, input, select, textarea, [role="slider"]'
const DRAG_VARS = ['--drag-x', '--drag-r', '--drag-p', '--drag-save', '--drag-skip']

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

// 살짝 건드렸을 때 깜빡이지 않도록 진행률 0.25부터 라벨 표시
export const labelOpacity = (progress) => clamp((progress - LABEL_START) / (1 - LABEL_START), 0, 1)

// 마지막 100ms 동안의 가로 속도(px/s)
export const releaseVelocity = (samples) => {
    const last = samples[samples.length - 1]
    if (!last) return 0
    const first = samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS) ?? last
    const elapsed = last.t - first.t
    return elapsed > 0 ? ((last.x - first.x) / elapsed) * 1000 : 0
}

const writeDrag = (root, dx, threshold) => {
    const progress = Math.min(Math.abs(dx) / threshold, 1)
    const label = labelOpacity(progress)
    root.style.setProperty('--drag-x', `${dx}px`)
    root.style.setProperty('--drag-r', `${swipeRotation(dx)}deg`)
    root.style.setProperty('--drag-p', String(progress))
    root.style.setProperty('--drag-save', String(dx > 0 ? label : 0))
    root.style.setProperty('--drag-skip', String(dx < 0 ? label : 0))
}

const clearDrag = (root) => {
    root.removeAttribute('data-dragging')
    DRAG_VARS.forEach((name) => root.style.removeProperty(name))
}

/**
 * 앞 카드 가로 끌기. 끄는 동안의 위치·회전·라벨은 리렌더 없이 묶음 요소(rootRef)의 CSS 변수로 갱신.
 * onSwipe(direction, { x, rotate, label })가 true를 돌려주면 넘긴 것으로 보고, 아니면 제자리로 복귀.
 * label은 놓는 순간의 방향 라벨 불투명도(튕겨 넘기면 1보다 작음)
 * 돌려주는 처리 함수는 앞 카드 요소에 붙임
 */
export default function useSwipe(rootRef, { onSwipe, disabled = false }) {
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

    const settle = (root) => {
        clearDrag(root)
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
            settle(root)
            return
        }
        const dx = event.clientX - drag.x0
        drag.samples.push({ x: event.clientX, t: event.timeStamp })
        const direction = swipeDirection(dx, releaseVelocity(drag.samples), drag.threshold)
        // iOS 자동재생은 사용자 입력 처리 안에서만 허용되므로 다음 곡 재생까지 이 핸들러 안에서 동기 호출
        const from = { x: dx, rotate: swipeRotation(dx), label: labelOpacity(Math.min(Math.abs(dx) / drag.threshold, 1)) }
        const accepted = direction ? onSwipeRef.current?.(direction, from) : false
        if (accepted) clearDrag(root)
        else settle(root)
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
            dragRef.current = {
                id: event.pointerId,
                x0: event.clientX,
                y0: event.clientY,
                axis: null,
                dx: 0,
                el: event.currentTarget,
                threshold: swipeThreshold(event.currentTarget.getBoundingClientRect().width),
                samples: [{ x: event.clientX, t: event.timeStamp }],
            }
        },
        onPointerMove: (event) => {
            const drag = dragRef.current
            const root = rootRef.current
            if (!drag || event.pointerId !== drag.id || !root) return
            const dx = event.clientX - drag.x0
            if (!drag.axis) {
                drag.axis = dragAxis(dx, event.clientY - drag.y0)
                if (drag.axis === 'y') {
                    dragRef.current = null
                    return
                }
                if (!drag.axis) return
                // 이미 놓인 포인터면 잡기가 실패해도 끌기는 이어감
                try {
                    drag.el.setPointerCapture?.(drag.id)
                } catch {
                    // 잡지 못해도 카드 위에서 움직이는 동안은 이벤트가 옴
                }
                root.setAttribute('data-dragging', '')
                window.getSelection?.()?.removeAllRanges()
            }
            drag.dx = dx
            drag.samples.push({ x: event.clientX, t: event.timeStamp })
            if (drag.samples.length > 8) drag.samples.shift()
            window.cancelAnimationFrame(frameRef.current)
            frameRef.current = window.requestAnimationFrame(() => writeDrag(root, drag.dx, drag.threshold))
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
