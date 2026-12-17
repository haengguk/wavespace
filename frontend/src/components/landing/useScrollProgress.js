import { useEffect } from 'react'

const PHONE_QUERY = '(max-width: 767px)'

const prefersReduced = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

const clampProgress = (value) => Math.min(1, Math.max(0, value))

// 요소 윗변이 화면 높이의 start 지점에서 span만큼 올라오는 동안 0 → 1(기본: 아래 95% → 위 20%)
const progressOf = (element, start, span) => {
    const height = window.innerHeight || 1
    const top = element.getBoundingClientRect().top
    return clampProgress((height * start - top) / (height * span))
}

// 문서 맨 위에서 요소 윗변까지. 스크롤 위치와 등장 전환(transform)에 흔들리지 않도록 offsetTop 합산
const documentTop = (element) => {
    let top = 0
    for (let node = element; node; node = node.offsetParent) top += node.offsetTop
    return top
}

// 스크롤 0에서 from, 요소 윗변이 화면 높이의 end 지점에 닿을 때 1
const progressFromTop = (element, from, end, height) => {
    const distance = Math.max(documentTop(element) - height * end, 1)
    return from + (1 - from) * clampProgress(window.scrollY / distance)
}

// 스크롤 진행도를 요소의 --p에 씀(리렌더 없음). 휠 한 칸의 계단을 rAF로 부드럽게 따라가고, 목표에 닿으면 반복을 멈춰 가만히 있을 때는 정지.
// phoneFrom: 첫 화면에 있는 요소용. 휴대폰은 기기마다 처음 보이는 위치가 달라 시작값이 제각각이므로 스크롤 0의 값을 고정하고 끝나는 자리는 그대로 둠.
// 움직임 줄이기면 처음부터 완성 상태(1)
export default function useScrollProgress(ref, { start = 0.95, span = 0.75, phoneFrom = null } = {}) {
    useEffect(() => {
        const element = ref.current
        if (!element) return undefined
        if (prefersReduced()) {
            element.style.setProperty('--p', '1')
            return undefined
        }
        const phone = window.matchMedia(PHONE_QUERY)
        let width = window.innerWidth
        let height = window.innerHeight
        const measure = () => (phoneFrom !== null && phone.matches
            ? progressFromTop(element, phoneFrom, start - span, height)
            : progressOf(element, start, span))
        let current = measure()
        let target = current
        let frame = 0
        let last = 0
        element.style.setProperty('--p', current.toFixed(4))

        // 따라붙는 비율을 프레임 수가 아니라 경과 시간으로(시간 상수 90ms ≈ 60Hz에서 프레임당 0.17). 120Hz 화면에서도 같은 질감
        const step = (now) => {
            const dt = Math.min(now - last, 100)
            last = now
            const gap = target - current
            current = Math.abs(gap) < 0.0015 ? target : current + gap * (1 - Math.exp(-dt / 90))
            element.style.setProperty('--p', current.toFixed(4))
            frame = current === target ? 0 : window.requestAnimationFrame(step)
        }
        const onScroll = () => {
            target = measure()
            if (!frame && target !== current) {
                last = performance.now()
                frame = window.requestAnimationFrame(step)
            }
        }
        const onResize = () => {
            // 휴대폰 주소창이 접히고 펴질 때는 높이만 바뀜. 스크롤 도중 값이 흔들리지 않도록 화면을 돌려 폭이 바뀔 때만 기준 높이 갱신
            if (window.innerWidth !== width) {
                width = window.innerWidth
                height = window.innerHeight
            }
            onScroll()
        }

        window.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onResize)
        return () => {
            window.cancelAnimationFrame(frame)
            window.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onResize)
        }
    }, [ref, start, span, phoneFrom])
}
