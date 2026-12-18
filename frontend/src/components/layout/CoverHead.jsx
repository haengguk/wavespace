import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import useCoverTone from '../../hooks/useCoverTone'
import { clearCoverHead, coverScopeStyle, setCoverHead, useOverDock } from './coverHeadStore'

const BAR_HEIGHT = 64

// 화면 폭 전체를 커버 색으로 칠하는 머리. 머리 변수를 자기 style에 넣어 안쪽 글자·버튼이 따르고,
// 머리 끝이 상단 막대 아래에 있는 동안 막대도 같은 색(스크롤 이벤트 대신 머리 끝 감시 하나).
// tone을 주면 커버에서 뽑지 않고 그 색으로 고정. underBar는 사진을 막대 밑(위로 65px)까지 까는 머리로,
// 맨 위에 있는 동안 막대를 비워 사진이 이어 보이게 하며, 내려가면 글이 막대와 겹치지 않도록 머리 색으로 채움
export default function CoverHead({ cover, tone: fixedTone, underBar = false, className = '', children, ...rest }) {
    const { tone: coverTone } = useCoverTone(fixedTone ? null : cover)
    const tone = fixedTone ?? coverTone
    const owner = useId()
    const sectionRef = useRef(null)
    const topRef = useRef(null)
    const endRef = useRef(null)

    // 사진이 붙으면 바탕은 전환 없이 바로 어두워지므로, 안쪽 단추도 이전 글자색에서 서서히 넘어오지 않게 그 순간만 전환을 끔.
    // 끈 채로 바뀐 색을 한 번 계산시킨 뒤 되돌려 hover 전환은 유지
    useLayoutEffect(() => {
        if (!underBar) return
        const section = sectionRef.current
        section.dataset.snap = ''
        void section.offsetWidth
        delete section.dataset.snap
    }, [underBar])

    useEffect(() => {
        setCoverHead(owner, { tone })
    }, [owner, tone])

    useEffect(() => () => clearCoverHead(owner), [owner])

    useEffect(() => {
        if (!underBar) return undefined
        setCoverHead(owner, { clearBar: true })
        const start = topRef.current
        const observer = start && typeof IntersectionObserver !== 'undefined'
            ? new IntersectionObserver(([entry]) => setCoverHead(owner, { clearBar: entry.isIntersecting }))
            : null
        observer?.observe(start)
        return () => {
            observer?.disconnect()
            setCoverHead(owner, { clearBar: false })
        }
    }, [owner, underBar])

    useOverDock(owner, endRef)

    useEffect(() => {
        const end = endRef.current
        if (!end || typeof IntersectionObserver === 'undefined') return undefined
        // 아래로 한없이 넓힌 판정 구간. 머리 끝이 화면보다 아래인 짧은 화면에서 한 번에 맨 위로 돌아와도 다시 알려 옴
        const observer = new IntersectionObserver(([entry]) => {
            setCoverHead(owner, { overHead: entry.isIntersecting })
        }, { root: document, rootMargin: `-${BAR_HEIGHT}px 0px 1000000px 0px` })
        observer.observe(end)
        return () => observer.disconnect()
    }, [owner])

    return (
        <section ref={sectionRef} className={`mb-cover-head relative ${underBar ? 'mb-under-bar' : ''} ${className}`} style={coverScopeStyle(tone)} data-tone={tone.tone} {...rest}>
            {underBar && <span ref={topRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-[65px] h-4" />}
            {children}
            <span ref={endRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" />
        </section>
    )
}
