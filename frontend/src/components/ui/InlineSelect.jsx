import { useId } from 'react'
import { ChevronDown } from 'lucide-react'

// '정렬 리스트 순서 ▾'처럼 라벨과 값이 한 줄로 읽히는 선택 상자. 폭은 고른 값(display) 글자만큼이고,
// 그 위에 투명한 네이티브 select를 겹쳐 모바일에서는 기기 기본 목록으로 열림.
// select는 768px 미만에서 16px라 iOS Safari 확대 없음
export default function InlineSelect({ label, value, display, onChange, disabled = false, children, className = '' }) {
    const id = useId()
    return (
        <label
            htmlFor={id}
            className={`relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg pl-2 pr-7 text-sm text-mb-text-2 hover:bg-mb-surface-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-mb-accent ${disabled ? 'pointer-events-none opacity-50' : 'cursor-pointer'} ${className}`}
        >
            <span>{label}</span>
            <span aria-hidden="true" className="max-w-[10rem] truncate font-semibold text-mb-text">{display}</span>
            <select
                id={id}
                aria-label={label}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                disabled={disabled}
                className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0 text-base md:text-sm"
            >
                {children}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 h-4 w-4" aria-hidden="true" />
        </label>
    )
}
