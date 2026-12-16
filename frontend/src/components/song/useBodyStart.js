import { useEffect, useRef } from 'react'
import { readScroll, rememberScroll } from '../../utils/scrollPositions'

// scroll-padding(상단 막대 + 8px)에 더하는 여백. 본문 시작은 위 여백을 뺀 첫 내용 자리라
// 제목은 막대에서 24px 아래에 오고 머리 아래 끝은 막대 뒤로 완전히 들어감
const GAP = 16

// 곡·앨범 상세에서 첫 화면과 리뷰 화면을 오갈 때 본문 시작이 상단 막대 뒤로 지나가 있으면 막대 바로 아래로 맞춤.
// 본문 시작이 보이는 동안은 보던 위치 유지
export default function useBodyStart(view) {
    const bodyStartRef = useRef(null)
    const pendingRef = useRef(false)

    const startY = () => {
        const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
        return Math.round(bodyStartRef.current.getBoundingClientRect().top + window.scrollY - padding - GAP)
    }

    // 다음 화면이 그려진 뒤 맞춤
    const alignBody = () => { pendingRef.current = true }

    // 뒤로 가기는 ScrollManager가 저장된 위치로 되돌리므로 움직이는 대신 그 기록의 위치를 고침
    const alignReturn = (scrollKey) => {
        const y = startY()
        if (readScroll(scrollKey) > y) rememberScroll(scrollKey, y)
    }

    useEffect(() => {
        if (!pendingRef.current) return
        pendingRef.current = false
        const y = startY()
        if (window.scrollY <= y) return
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' })
    }, [view])

    return { bodyStartRef, alignBody, alignReturn }
}
