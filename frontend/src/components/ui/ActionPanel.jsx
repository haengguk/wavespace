import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'

const GAP = 8
// 화면 좌우 끝에 남길 자리
const EDGE = 16
// 닫힘 모션이 끝난 뒤 걷어 냄
const EXIT_MS = 150

const KEY_STEPS = { ArrowDown: 1, ArrowUp: -1 }

const controlsIn = (panel) => [...panel.querySelectorAll(':is(a, button):not(:disabled)')]

const ITEM = 'flex h-11 w-full items-center gap-2.5 whitespace-nowrap px-4 text-left text-body text-mb-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:text-mb-text-2 disabled:hover:bg-transparent'

// 단추 바로 아래, 자리가 모자라면 위. 둘 다 모자란 낮은 화면은 단추를 덮더라도 판 전체가 보이게.
// 쓸 수 있는 높이는 고정 머리글·하단 탭·미리듣기 막대를 반영해 둔 문서의 스크롤 여백으로 계산하고,
// 문서 좌표로 놓아 스크롤하면 단추와 함께 움직임
function place(panel, anchor, align) {
    const rect = anchor.getBoundingClientRect()
    const root = getComputedStyle(document.documentElement)
    const min = parseFloat(root.scrollPaddingTop) || GAP
    const max = window.innerHeight - (parseFloat(root.scrollPaddingBottom) || GAP)
    panel.style.maxHeight = `${max - min}px`

    const { offsetWidth: width, offsetHeight: height } = panel
    const below = rect.bottom + GAP
    const above = rect.top - GAP - height
    const up = below + height > max && above >= min
    const top = up ? above : Math.max(min, Math.min(below, max - height))
    const wanted = align === 'right' ? rect.right - width : rect.left
    const left = Math.max(EDGE, Math.min(wanted, document.documentElement.clientWidth - width - EDGE))
    panel.style.top = `${top + window.scrollY}px`
    panel.style.left = `${left + window.scrollX}px`
    panel.style.transformOrigin = `${rect.left + rect.width / 2 - left}px ${up ? '100%' : '0'}`
    panel.style.setProperty('--mb-pop-y', up ? '4px' : '-4px')
}

// ActionSheet의 넓은 화면 모양. 배경을 덮지 않고 anchor(누른 단추)에 붙는 작은 판.
// 항목에 링크가 섞여 menu 역할 대신 aria-expanded 단추로 여닫는 비모달 대화상자.
// 여는 단추가 화면마다 달라 열림 표시(aria-expanded·aria-controls)도 여기서 단추에 직접 표시
export default function ActionPanel({ anchor, align, title, items, footer, onClose }) {
    const panelId = useId()
    const panelRef = useRef(null)
    const [open, setOpen] = useState(true)
    const toggle = useEffectEvent(() => setOpen(!open))
    const finish = useEffectEvent(() => onClose())

    useLayoutEffect(() => {
        const panel = panelRef.current
        const update = () => place(panel, anchor, align)
        update()
        const observer = new ResizeObserver(update)
        observer.observe(panel)
        window.addEventListener('resize', update)
        return () => {
            observer.disconnect()
            window.removeEventListener('resize', update)
        }
    }, [anchor, align])

    useLayoutEffect(() => {
        anchor.setAttribute('aria-expanded', String(open))
        if (!open) return undefined
        anchor.setAttribute('aria-controls', panelId)
        const [first = panelRef.current] = controlsIn(panelRef.current)
        first.focus({ preventScroll: true })
        return () => {
            anchor.setAttribute('aria-expanded', 'false')
            anchor.removeAttribute('aria-controls')
        }
    }, [anchor, open, panelId])

    useEffect(() => {
        if (open) return undefined
        const timer = setTimeout(() => finish(), EXIT_MS)
        return () => clearTimeout(timer)
    }, [open])

    useEffect(() => {
        const onPointerDown = (event) => {
            if (!panelRef.current?.contains(event.target) && !anchor.contains(event.target)) setOpen(false)
        }
        const onAnchorClick = () => toggle()
        document.addEventListener('pointerdown', onPointerDown)
        anchor.addEventListener('click', onAnchorClick)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
            anchor.removeEventListener('click', onAnchorClick)
        }
    }, [anchor])

    const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            setOpen(false)
            anchor.focus()
            return
        }
        const nodes = controlsIn(panelRef.current)
        const current = nodes.indexOf(document.activeElement)
        if (event.key in KEY_STEPS) {
            event.preventDefault()
            nodes[(current + KEY_STEPS[event.key] + nodes.length) % nodes.length]?.focus()
            return
        }
        // 판은 문서 끝에 그려져 있으므로, 끝에서 Tab을 누르면 단추로 초점을 옮겨 브라우저가 단추 다음 요소로 넘어가게 함
        if (event.key === 'Tab' && (event.shiftKey ? current <= 0 : current === nodes.length - 1)) {
            if (event.shiftKey) event.preventDefault()
            setOpen(false)
            anchor.focus()
        }
    }

    const handleBlur = (event) => {
        const next = event.relatedTarget
        if (next && next !== anchor && !panelRef.current.contains(next)) setOpen(false)
    }

    const run = (item) => {
        if (!item.keepOpen) {
            // 이어 열린 대화상자가 닫힐 때 초점이 단추로 돌아오도록 먼저 단추로 되돌림
            anchor.focus({ preventScroll: true })
            onClose()
        }
        item.onClick()
    }

    return createPortal(
        <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={title}
            tabIndex={-1}
            data-state={open ? 'open' : 'closed'}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            className="mb-menu-pop mb-float absolute left-0 top-0 z-30 w-max min-w-48 max-w-[300px] overflow-y-auto overscroll-contain py-1.5 focus:outline-none data-[state=closed]:pointer-events-none"
        >
            <ul>
                {items.map((item) => (
                    <li key={item.key}>
                        {item.to ? (
                            <Link to={item.to} onClick={onClose} className={ITEM}>{item.leading}<span>{item.label}</span></Link>
                        ) : (
                            <button type="button" onClick={() => run(item)} disabled={item.disabled} className={ITEM}>{item.leading}<span>{item.label}</span></button>
                        )}
                    </li>
                ))}
            </ul>
            <div className="mt-1.5 flex flex-col items-start gap-1 border-t border-mb-border px-4 pt-1.5 empty:hidden">{footer}</div>
        </div>,
        document.body,
    )
}
