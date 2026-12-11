import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from 'react'
import { MoreHorizontal } from 'lucide-react'
import RoundButton from './RoundButton'

const ITEM_HEIGHT = 44
// 메뉴 안쪽 여백과 모바일 하단 막대에 가리지 않을 자리
const BOTTOM_SPACE = 104

const KEY_STEPS = { ArrowDown: 1, ArrowUp: -1 }

// 글자 없는 ··· 단추로 여는 작은 메뉴. items: [{ key, label, icon, danger, onSelect }], 비면 그리지 않음.
// 화살표·Home·End로 옮기고 Esc·Tab·바깥 누름으로 닫힘. 고르면 초점을 단추로 되돌린 뒤 실행해, 이어 열린 대화상자가 닫힐 때도 초점이 단추로 옴
// buttonRef는 메뉴 밖에서 초점을 단추로 되돌릴 때(삭제 확인 취소 등)
export default function OverflowMenu({ items, label = '더 보기', buttonRef, className = '' }) {
    const menuId = useId()
    const rootRef = useRef(null)
    const ownRef = useRef(null)
    const triggerRef = buttonRef ?? ownRef
    const menuRef = useRef(null)
    const focusLastRef = useRef(false)
    const [state, setState] = useState('closed')
    const [above, setAbove] = useState(false)
    const open = state === 'open'

    const menuItems = () => [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])]

    const show = ({ last = false } = {}) => {
        const { bottom } = triggerRef.current.getBoundingClientRect()
        setAbove(window.innerHeight - bottom < items.length * ITEM_HEIGHT + BOTTOM_SPACE)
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
                tone="plain"
                label={label}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? menuId : undefined}
                onClick={() => (open ? hide() : show())}
                onKeyDown={handleTriggerKeyDown}
            >
                <MoreHorizontal aria-hidden="true" />
            </RoundButton>
            {state !== 'closed' && (
                <div
                    ref={menuRef}
                    id={menuId}
                    role="menu"
                    aria-label={label}
                    tabIndex={-1}
                    data-state={open ? 'open' : 'closed'}
                    onKeyDown={handleMenuKeyDown}
                    onAnimationEnd={(event) => { if (!open && event.target === event.currentTarget) setState('closed') }}
                    className={`mb-menu-pop ${above ? 'mb-menu-pop-up bottom-full' : 'mb-menu-pop-right top-full'} absolute right-2 z-20 w-36 overflow-hidden mb-float py-1.5 focus:outline-none data-[state=closed]:pointer-events-none`}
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
