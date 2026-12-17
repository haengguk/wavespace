import { useEffect, useRef } from 'react'
import { ErrorNotice } from '../ui'

// 머리 동작 줄(좋아요·나중에 듣기) 바로 아래의 실패 안내. 빨간 오류 글자는 색·사진 머리 위에서 대비가 모자라 흰 면 위에.
// 휴대폰 첫 화면에서는 이 자리가 떠 있는 하단 탭 뒤라, 나타날 때 가려진 만큼만 스크롤
export default function HeadActionError({ children }) {
    const ref = useRef(null)

    useEffect(() => {
        if (!children) return
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ref.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
    }, [children])

    if (!children) return null
    return (
        <div ref={ref} className="mt-3">
            <ErrorNotice className="rounded-md bg-white px-2.5 py-1.5 text-left">{children}</ErrorNotice>
        </div>
    )
}
