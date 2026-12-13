import { Check, LoaderCircle } from 'lucide-react'

const AVAILABLE_TEXT = '사용할 수 있는 이름입니다.'

// 끝쪽 확인 표시. 확인 중엔 스피너, 쓸 수 있으면 체크로 바꿔 끼우고 그 밖에는 자리만 차지
function StatusMark({ status }) {
    const checking = status === 'checking'
    const available = status === 'available'
    return (
        <span
            aria-hidden="true"
            data-done={available || undefined}
            className={`mb-icon-swap relative mr-3 inline-flex h-4 w-4 shrink-0 transition-opacity duration-150 ${checking || available ? 'opacity-100' : 'opacity-0'}`}
        >
            <span className="mb-icon-swap-from absolute inset-0 text-mb-text-2">
                <LoaderCircle className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
            </span>
            <Check className="mb-icon-swap-to absolute inset-0 h-4 w-4 text-mb-accent-text" strokeWidth={2.5} />
        </span>
    )
}

// 공개 사용자 이름 입력칸. @ 접두와 확인 표시는 칸 테두리 안에 두고,
// 안내·오류·확인 결과는 칸 아래 한 자리에서 하나만 보여 줌
export default function UsernameField({
    id,
    label = '사용자 이름',
    value,
    onChange,
    onBlur,
    error = '',
    availability,
    hint,
    autoFocus = false,
    className = '',
}) {
    const noteId = `${id}-note`
    const shownError = error || (availability.status === 'unavailable' ? availability.message : '')
    const available = !shownError && availability.status === 'available'
    const note = shownError || (available ? AVAILABLE_TEXT : hint)

    // 접두·여백을 눌러도 입력칸으로 커서를 옮김
    const focusInput = (event) => {
        if (event.target.tagName === 'INPUT') return
        event.preventDefault()
        document.getElementById(id)?.focus()
    }

    return (
        <div className={className}>
            <label htmlFor={id} className="block text-title font-semibold">{label}</label>
            {/* SOFT_FIELD_CLASS와 같은 회색 면. 접두·확인 표시를 칸 안에 두려고 겉 칸이 고리를 맡음 */}
            <div
                onMouseDown={focusInput}
                className={`mt-2 flex h-11 cursor-text items-center rounded-[12px] bg-mb-surface-2 ring-1 transition-shadow ${shownError ? 'ring-mb-danger' : 'ring-transparent focus-within:ring-black/15'}`}
            >
                <span aria-hidden="true" className="select-none pl-3 text-base text-mb-text-2 md:text-body">@</span>
                <input
                    id={id}
                    type="text"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    onBlur={onBlur}
                    autoFocus={autoFocus}
                    autoComplete="nickname"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={Boolean(shownError)}
                    aria-describedby={noteId}
                    className="h-full min-w-0 flex-1 bg-transparent pl-0.5 pr-2 text-base text-mb-text outline-none placeholder:text-mb-text-2 focus-visible:outline-none md:text-body"
                />
                <StatusMark status={shownError ? 'idle' : availability.status} />
            </div>
            <p
                id={noteId}
                aria-live="polite"
                className={`mt-1 text-sm ${shownError ? 'text-mb-danger' : available ? 'text-mb-accent-text' : 'text-mb-text-2'}`}
            >
                {note}
            </p>
        </div>
    )
}
