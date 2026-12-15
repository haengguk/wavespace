import { useEffect, useEffectEvent } from 'react'

// 헤더 아래로 펼친 층이 덮는 본문 영역. 머리글은 층과 여닫는 단추가 있어 제외
const BACKGROUND = 'main, footer, nav[aria-label="하단 메뉴"], [role="region"][aria-label="미리듣기 플레이어"]'
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]'

// 모바일 메뉴 서랍·알림 시트 공용 모달 처리. 열린 동안 배경 inert·본문 스크롤 잠금·층으로 초점 이동,
// Tab은 여닫는 단추와 층 안에서만 순환, Esc는 onEscape. 층이 늦게 그려지면(지연 로딩) 붙는 순간부터 적용.
// 닫힐 때 초점이 층 안이나 빈 곳에 남아 있으면 여닫는 단추로 복귀
export default function useModalLayer({ active, layer, triggerRef, onEscape }) {
    const escape = useEffectEvent(() => onEscape?.())

    useEffect(() => {
        if (!active || !layer) return undefined
        const trigger = triggerRef.current
        layer.focus({ preventScroll: true })

        const background = Array.from(document.querySelectorAll(BACKGROUND))
        background.forEach((el) => { el.inert = true })
        const prevOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        // tabIndex -1(스크린리더 전용 닫기 단추 등)은 Tab 순서 밖이라 순환 끝점에서 제외
        const getFocusables = () => {
            const inside = Array.from(layer.querySelectorAll(FOCUSABLE)).filter((el) => el.tabIndex >= 0)
            return trigger ? [trigger, ...inside] : inside
        }

        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                escape()
                return
            }
            if (event.key !== 'Tab') return
            const focusables = getFocusables()
            if (focusables.length === 0) return
            const first = focusables[0]
            const last = focusables[focusables.length - 1]
            const current = document.activeElement
            if (event.shiftKey) {
                if (current === first || current === layer || !focusables.includes(current)) {
                    event.preventDefault()
                    last.focus()
                }
            } else if (current === last) {
                event.preventDefault()
                first.focus()
            }
        }
        document.addEventListener('keydown', onKeyDown)

        return () => {
            document.removeEventListener('keydown', onKeyDown)
            background.forEach((el) => { el.inert = false })
            document.body.style.overflow = prevOverflow
            const current = document.activeElement
            if (!current || current === document.body || layer.contains(current)) {
                trigger?.focus({ preventScroll: true })
            }
        }
    }, [active, layer, triggerRef])
}
