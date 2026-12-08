import { useId, useRef } from 'react'
import { Check } from 'lucide-react'

function OptionRow({ option, selected, onSelect, onKeyDown, buttonRef }) {
    return (
        <button
            ref={buttonRef}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={onSelect}
            onKeyDown={onKeyDown}
            className={`flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 text-left text-title hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] ${selected ? 'font-semibold text-mb-text' : 'text-mb-text-2 hover:text-mb-text'}`}
        >
            <span className="flex w-4 shrink-0 justify-center">
                {selected && <Check className="h-4 w-4 text-mb-accent" strokeWidth={2.5} aria-hidden="true" />}
            </span>
            {option.label}
        </button>
    )
}

// 하나만 고르는 세로 목록. 고른 줄에 코발트 체크. 방향키로 옮기면 바로 선택(SegmentedControl과 같은 radiogroup 규칙).
// option.group이 있으면 같은 group끼리 묶고 묶음 이름을 위에 둠. 방향키는 묶음을 넘어 이어짐
export default function OptionList({ label, options, value, onChange }) {
    const refs = useRef([])
    const idBase = useId()
    const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))

    const handleKeyDown = (event, index) => {
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
        if (!step) return
        event.preventDefault()
        const next = (index + step + options.length) % options.length
        onChange(options[next].value)
        refs.current[next]?.focus()
    }

    const row = (option, index) => (
        <OptionRow
            key={option.value}
            option={option}
            selected={index === selectedIndex}
            onSelect={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            buttonRef={(node) => { refs.current[index] = node }}
        />
    )

    const groups = []
    options.forEach((option, index) => {
        const last = groups[groups.length - 1]
        if (last && last.name === option.group) last.rows.push(row(option, index))
        else groups.push({ name: option.group, rows: [row(option, index)] })
    })

    return (
        <div role="radiogroup" aria-label={label} className="p-1.5">
            {groups.map((group, index) => (
                group.name ? (
                    <div key={group.name} role="group" aria-labelledby={`${idBase}-${index}`} className={index > 0 ? 'mt-2' : undefined}>
                        <p id={`${idBase}-${index}`} className="px-2.5 pb-1 pt-2.5 text-body text-mb-text-2">{group.name}</p>
                        {group.rows}
                    </div>
                ) : group.rows
            ))}
        </div>
    )
}
