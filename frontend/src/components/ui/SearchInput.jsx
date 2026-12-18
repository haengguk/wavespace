import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { endsWithHangulSyllable, endsWithIncompleteHangul } from '../../utils/hangulInput'
import { SOFT_FOCUS_CLASS } from './fieldClass'

const SIZE_CLASSES = {
    md: {
        input: 'h-11 pl-9 pr-10 text-base md:text-body',
        icon: 'left-3 h-4 w-4',
    },
    lg: {
        input: 'h-12 pl-12 pr-11 text-base',
        icon: 'left-4 h-5 w-5',
    },
}

// 미완성 글자는 디바운스 전송 보류. 한글은 음절마다 조합이 이어져 마지막 음절이 다음 입력 전까지 조합 상태로 남으므로,
// 조합 중이라도 완성 음절로 끝나면 전송. 그 밖의 조합(일본어·중국어 변환 전)은 조합이 끝날 때까지 보류
const unsettled = (text, composing) => endsWithIncompleteHangul(text) || (composing && !endsWithHangulSyllable(text))

// 디바운스·외부 주소 동기화·명시적 지우기 단추를 묶은 공용 검색 입력칸
export default function SearchInput({
    value = '',
    onChange,
    onSubmit,
    placeholder = '검색어를 입력하세요',
    label = '검색',
    formLabel = '검색',
    maxLength,
    debounceMs = 400,
    size = 'md',
    className = '',
    autoComplete = 'off',
    spellCheck = false,
}) {
    const [input, setInput] = useState(value)
    const [syncedValue, setSyncedValue] = useState(value)
    const timerRef = useRef(null)
    const inputRef = useRef(null)

    if (value !== syncedValue) {
        setSyncedValue(value)
        // 사용자가 입력 중인 끝 공백·조합 글자는 덮어쓰지 않음
        if (value !== input.trim()) setInput(value)
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    const commit = (next) => {
        clearTimeout(timerRef.current)
        const trimmed = next.trim()
        onChange?.(trimmed)
        onSubmit?.(trimmed)
    }

    const scheduleChange = (next, composing = false) => {
        clearTimeout(timerRef.current)
        const trimmed = next.trim()
        if (unsettled(trimmed, composing)) return
        timerRef.current = setTimeout(() => onChange?.(trimmed), debounceMs)
    }

    const handleChange = (event) => {
        const next = event.target.value
        setInput(next)
        scheduleChange(next, event.nativeEvent.isComposing)
    }

    const handleClear = () => {
        clearTimeout(timerRef.current)
        setInput('')
        onChange?.('')
        inputRef.current?.focus()
    }

    const styles = SIZE_CLASSES[size] ?? SIZE_CLASSES.md

    return (
        <form
            role="search"
            aria-label={formLabel}
            onSubmit={(event) => {
                event.preventDefault()
                commit(input)
            }}
            className={`relative ${className}`}
        >
            <Search className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-mb-text-2 ${styles.icon}`} aria-hidden="true" />
            <input
                ref={inputRef}
                type="search"
                value={input}
                maxLength={maxLength}
                onChange={handleChange}
                onCompositionEnd={(event) => scheduleChange(event.currentTarget.value)}
                placeholder={placeholder}
                aria-label={label}
                autoComplete={autoComplete}
                spellCheck={spellCheck}
                className={`w-full rounded-xl border-0 bg-mb-surface-2 text-mb-text placeholder:text-mb-text-2 [&::-webkit-search-cancel-button]:hidden ${SOFT_FOCUS_CLASS} ${styles.input}`}
            />
            {input && (
                <button
                    type="button"
                    onClick={handleClear}
                    aria-label="입력 지우기"
                    className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-mb-text-2 before:absolute before:-inset-1 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            )}
        </form>
    )
}
