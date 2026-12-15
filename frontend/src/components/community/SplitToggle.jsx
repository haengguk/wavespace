import { useRef } from 'react'
import { tabId } from '../ui/tabIds'

const KEY_STEPS = { ArrowRight: 1, ArrowLeft: -1 }

// 두 칸 정렬 알약. 반쪽마다 1px 테두리 면(.mb-split-edge) 위에 흰 단추, 오른쪽 반쪽은 1px 겹쳐 가운데 선 하나만.
// 탭 묶음이라 화살표·Home·End로 옮기며 바로 고르고, 패널은 `${idBase}-panel`
export default function SplitToggle({ items, value, onChange, label, idBase }) {
    const refs = useRef([])

    const handleKeyDown = (event, index) => {
        let next
        if (event.key in KEY_STEPS) next = (index + KEY_STEPS[event.key] + items.length) % items.length
        else if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = items.length - 1
        else return
        event.preventDefault()
        refs.current[next]?.focus()
        onChange(items[next].key)
    }

    return (
        <div role="tablist" aria-label={label} className="inline-flex items-center rounded-full bg-mb-surface">
            {items.map((item, index) => {
                const active = item.key === value
                const left = index === 0
                const round = left ? 'rounded-l-full' : 'rounded-r-full'
                return (
                    <span
                        key={item.key}
                        data-side={left ? 'left' : 'right'}
                        data-active={active || undefined}
                        className={`mb-split-edge relative block p-px ${round} ${left ? '' : '-ml-px'} ${active ? 'z-[1]' : ''}`}
                    >
                        <button
                            ref={(node) => { refs.current[index] = node }}
                            type="button"
                            role="tab"
                            id={tabId(idBase, item.key)}
                            aria-controls={`${idBase}-panel`}
                            aria-selected={active}
                            tabIndex={active ? 0 : -1}
                            onClick={() => onChange(item.key)}
                            onKeyDown={(event) => handleKeyDown(event, index)}
                            className={`mb-split-tab relative block bg-mb-surface px-6 py-1.5 text-sm font-semibold tracking-tight transition-colors before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] ${round}`}
                        >
                            {item.label}
                        </button>
                    </span>
                )
            })}
        </div>
    )
}
