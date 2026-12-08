import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import useHeightGlide from '../../hooks/useHeightGlide'
import OptionList from './OptionList'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// 머리를 눌러 목록을 펼치는 필터 카드. 값이 있으면 머리 오른쪽에 지우기 단추(정렬처럼 늘 값이 있는 칸은 clearable 끔)
export default function FilterDisclosure({ label, valueLabel, options, value, onChange, clearable = true, defaultOpen = false }) {
    const [expanded, setExpanded] = useState(defaultOpen)
    const [shown, setShown] = useState(defaultOpen)
    const bodyRef = useRef(null)
    const headRef = useRef(null)
    const openingRef = useRef(false)
    const { glide, stop } = useHeightGlide(bodyRef)
    const bodyId = useId()

    useLayoutEffect(() => {
        if (!shown || !openingRef.current) return
        openingRef.current = false
        if (!prefersReducedMotion()) glide(0, bodyRef.current.scrollHeight)
    }, [shown, glide])

    const toggle = () => {
        if (!expanded) {
            stop()
            openingRef.current = true
            setExpanded(true)
            setShown(true)
            return
        }
        setExpanded(false)
        const node = bodyRef.current
        if (!node || prefersReducedMotion()) {
            setShown(false)
            return
        }
        const from = node.getBoundingClientRect().height
        stop()
        glide(from, 0, { collapse: true, onDone: () => setShown(false) })
    }

    return (
        <div className="rounded-lg border border-mb-border/80 bg-mb-surface">
            <div className="flex items-center pr-2">
                <button
                    ref={headRef}
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={bodyId}
                    onClick={toggle}
                    className="flex h-14 min-w-0 flex-1 items-center gap-2 rounded-lg pl-4 pr-2 text-left focus-visible:outline-offset-[-2px]"
                >
                    <span className="flex-1 text-body text-mb-text-2">{label}</span>
                    <span className="truncate text-title font-semibold text-mb-text">{valueLabel}</span>
                    <ChevronDown className="mb-chevron-flip h-4 w-4 shrink-0 text-mb-text-2" data-flipped={expanded ? '' : undefined} aria-hidden="true" />
                </button>
                {clearable && value && (
                    <button
                        type="button"
                        onClick={() => {
                            // 지우면 이 단추가 사라져 초점이 문서 처음으로 떨어지므로 같은 카드 머리로 이동
                            headRef.current?.focus()
                            onChange('')
                        }}
                        aria-label={`${label} 조건 지우기`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                )}
            </div>
            {shown && (
                <div ref={bodyRef} id={bodyId} className="border-t border-mb-border" inert={expanded ? undefined : true}>
                    <OptionList label={label} options={options} value={value} onChange={onChange} />
                </div>
            )}
        </div>
    )
}
