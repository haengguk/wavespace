import { useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import useHeightGlide from '../../hooks/useHeightGlide'

const CLAMP_CLASS = { 3: 'line-clamp-3', 4: 'line-clamp-4', 5: 'line-clamp-5', 6: 'line-clamp-6' }
const BODY_CLASS = 'mt-2 max-w-[68ch] whitespace-pre-wrap text-body leading-relaxed text-mb-text [overflow-wrap:break-word]'

// 긴 본문은 lines줄(기본 여섯 줄)까지만 보이고, 더 보기로 높이가 스프링으로 펼쳐진다.
// 접을 때는 글이 그대로인 채 높이만 줄고, 끝나면 말줄임이 돌아온다.
// excerpt는 접혀 있을 때만 보일 글(빈 줄을 줄인 발췌 등). 없으면 본문 그대로.
// 카드 전체가 링크인 곳에서도 누를 수 있도록 더 보기 단추는 링크 위층(z-10)
export default function ExpandableComment({ text, excerpt = text, lines = 6, className = BODY_CLASS }) {
    const [expanded, setExpanded] = useState(false)
    const [clamped, setClamped] = useState(true)
    const [overflowing, setOverflowing] = useState(false)
    const ref = useRef(null)
    const { glide, stop } = useHeightGlide(ref)

    useLayoutEffect(() => {
        const node = ref.current
        if (!node || !clamped) return undefined
        const check = () => setOverflowing(node.scrollHeight > node.clientHeight + 1)
        check()
        const observer = new ResizeObserver(check)
        observer.observe(node)
        return () => observer.disconnect()
    }, [clamped, excerpt])

    const toggle = () => {
        const node = ref.current
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const from = node.getBoundingClientRect().height
        // 진행 중이던 전환은 현재 높이에서 끊고 이어 감
        stop()

        if (!expanded) {
            flushSync(() => { setExpanded(true); setClamped(false) })
            if (reduce) return
            glide(from, node.scrollHeight)
            return
        }

        setExpanded(false)
        if (reduce) {
            setClamped(true)
            return
        }
        const lineHeight = parseFloat(getComputedStyle(node).lineHeight)
        glide(from, Math.min(from, lineHeight * lines), { onDone: () => setClamped(true), collapse: true })
    }

    return (
        <>
            <p
                ref={ref}
                className={`${className} ${clamped ? CLAMP_CLASS[lines] : ''}`}
            >
                {clamped ? excerpt : text}
            </p>
            {(expanded || overflowing) && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={toggle}
                    className="relative z-10 mt-1 rounded text-sm font-semibold text-mb-accent-text before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:underline"
                >
                    {expanded ? '접기' : '더 보기'}
                </button>
            )}
        </>
    )
}
