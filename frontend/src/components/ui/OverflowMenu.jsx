import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import RoundButton from './RoundButton'

const ITEM_HEIGHT = 44
// 메뉴 안쪽 여백과 모바일 하단 막대에 가리지 않을 자리
const BOTTOM_SPACE = 104

// 왼쪽 선에 맞추는 메뉴(w-48)의 폭과, 화면 오른쪽에 남길 자리
const LEFT_MENU_WIDTH = 192
const EDGE_SPACE = 16

// 넘친 부분을 자르는 조상(가로로 넘기는 줄 등)의 위쪽 끝. 그 선을 넘겨 위로 열면 메뉴가 잘림
const clipTopOf = (node) => {
    for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(parent).overflowY)) return parent.getBoundingClientRect().top
    }
    return -Infinity
}

const KEY_STEPS = { ArrowDown: 1, ArrowUp: -1 }

// 글자 없는 ··· 단추(icon으로 바꿀 수 있음)로 여는 작은 메뉴. items: [{ key, label, icon, danger, onSelect }], 비면 그리지 않음.
// 화살표·Home·End로 옮기고 Esc·Tab·바깥 누름으로 닫힘. 고르면 초점을 단추로 되돌린 뒤 실행해, 이어 열린 대화상자가 닫힐 때도 초점이 단추로 옴
// buttonRef는 메뉴 밖에서 초점을 단추로 되돌릴 때(삭제 확인 취소 등). tone은 RoundButton의 모양, align은 메뉴를 맞출 쪽
export default function OverflowMenu({ items, label = '더 보기', icon = MoreHorizontal, tone = 'plain', align = 'right', buttonRef, className = '' }) {
    const TriggerIcon = icon
    const menuId = useId()
    const rootRef = useRef(null)
    const ownRef = useRef(null)
    const triggerRef = buttonRef ?? ownRef
    const menuRef = useRef(null)
    const focusLastRef = useRef(false)
    const [state, setState] = useState('closed')
    const [above, setAbove] = useState(false)
    const [shift, setShift] = useState(0)
    const open = state === 'open'

    const menuItems = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])]

    const show = ({ last = false } = {}) => {
        const { top, bottom, left } = triggerRef.current.getBoundingClientRect()
        const height = items.length * ITEM_HEIGHT
        // 화면 오른쪽을 넘는 만큼만 왼쪽으로
        setShift(Math.min(0, window.innerWidth - EDGE_SPACE - LEFT_MENU_WIDTH - left))
        setAbove(window.innerHeight - bottom < height + BOTTOM_SPACE && top - clipTopOf(triggerRef.current) > height)
        focusLastRef.current = last
        setState('open')
    }
    const hide = ({ refocus = false } = {}) => {
        setState('closing')
        if (refocus) triggerRef.current?.focus()
    }
    const dismiss = useEffectEvent(() => hide())

    useLayoutEffect(() => {
        if (!open) return
        menuItems().at(focusLastRef.current ? -1 : 0)?.focus()
    }, [open])

    useEffect(() => {
        if (!open) return undefined
        const root = rootRef.current
        // 카드 전체가 링크인 자리에서는 메뉴를 닫으려던 누름이 카드 이동으로 이어지지 않도록 그 클릭까지 막음
        const card = root.closest('article')
        const onPointerDown = (event) => {
            if (!(card ?? root).contains(event.target)) dismiss()
        }
        const onClick = (event) => {
            if (!card?.contains(event.target) || root.contains(event.target)) return
            dismiss()
            if (!event.target.closest('a, button')) event.stopPropagation()
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('click', onClick, true)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
            document.removeEventListener('click', onClick, true)
        }
    }, [open])

    if (items.length === 0) return null

    const toLeft = align === 'left'
    const placeX = toLeft ? 'w-48' : 'right-2 w-36'
    const placeY = above ? 'mb-menu-pop-up bottom-full' : `${toLeft ? '' : 'mb-menu-pop-right'} top-full`

    const handleTriggerKeyDown = (event) => {
        if (open || !(event.key in KEY_STEPS)) return
        event.preventDefault()
        show({ last: event.key === 'ArrowUp' })
    }

    const handleMenuKeyDown = (event) => {
        if (event.key === 'Tab') {
            hide()
            return
        }
        if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            hide({ refocus: true })
            return
        }
        const nodes = menuItems()
        const current = nodes.indexOf(document.activeElement)
        let next
        if (event.key in KEY_STEPS) next = (current + KEY_STEPS[event.key] + nodes.length) % nodes.length
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = nodes.length - 1
        else return
        event.preventDefault()
        nodes[next].focus()
    }

    const select = (item) => {
        triggerRef.current?.focus()
        setState('closed')
        item.onSelect()
    }

    return (
        // 메뉴 여백을 눌러도 카드 링크로 이어지지 않게 여기서 멈춤
        <div ref={rootRef} className={`relative inline-flex shrink-0 ${className}`} onClick={(event) => event.stopPropagation()}>
            <RoundButton
                ref={triggerRef}
                tone={tone}
                label={label}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                onClick={() => (open ? hide() : show())}
                onKeyDown={handleTriggerKeyDown}
            >
                <TriggerIcon aria-hidden="true" />
            </RoundButton>
            {state !== 'closed' && (
                <div
                    ref={menuRef}
                    id={menuId}
                    role="menu"
                    aria-label={label}
                    tabIndex={-1}
                    style={toLeft ? { left: shift } : undefined}
                    data-state={open ? 'open' : 'closed'}
                    onKeyDown={handleMenuKeyDown}
                    onAnimationEnd={(event) => { if (!open && event.target === event.currentTarget) setState('closed') }}
                    className={`mb-menu-pop ${placeY} ${placeX} absolute z-20 overflow-hidden mb-float py-1.5 focus:outline-none data-[state=closed]:pointer-events-none`}
                >
                    {items.map((item) => {
                        const Icon = item.icon
                        return (
                            <button
                                key={item.key}
                                type="button"
                                role="menuitem"
                                tabIndex={-1}
                                onClick={() => select(item)}
                                className={`flex h-11 w-full items-center gap-2.5 px-4 text-left text-body hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] ${item.danger ? 'text-mb-danger' : 'text-mb-text'}`}
                            >
                                {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                                {item.label}
                            </button>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
