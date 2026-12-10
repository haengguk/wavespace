import { useEffect, useId, useRef } from 'react'
import useCoverTone from '../../hooks/useCoverTone'
import { clearCoverHead, coverScopeStyle, setCoverHead } from './coverHeadStore'

const BAR_HEIGHT = 64

// 화면 폭 전체를 커버 색으로 칠하는 머리. 머리 변수를 자기 style에 넣어 안쪽 글자·버튼이 따르고,
// 머리 끝이 상단 막대 아래에 있는 동안 막대도 같은 색(스크롤 이벤트 대신 머리 끝 감시 하나)
export default function CoverHead({ cover, className = '', children, ...rest }) {
    const { tone } = useCoverTone(cover)
    const owner = useId()
    const endRef = useRef(null)

    useEffect(() => {
        setCoverHead(owner, { tone })
    }, [owner, tone])

    useEffect(() => () => clearCoverHead(owner), [owner])

    useEffect(() => {
        const end = endRef.current
        if (!end || typeof IntersectionObserver === 'undefined') return undefined
        const observer = new IntersectionObserver(([entry]) => {
            setCoverHead(owner, { overHead: entry.isIntersecting || entry.boundingClientRect.top > BAR_HEIGHT })
        }, { rootMargin: `-${BAR_HEIGHT}px 0px 0px 0px` })
        observer.observe(end)
        return () => observer.disconnect()
    }, [owner])

    return (
        <section className={`mb-cover-head relative ${className}`} style={coverScopeStyle(tone)} data-tone={tone.tone} {...rest}>
            {children}
            <span ref={endRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" />
        </section>
    )
}
