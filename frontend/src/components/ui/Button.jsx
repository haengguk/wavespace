import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'

// sm은 보이는 높이 36px이고, 눌리는 영역은 가상 요소로 44px까지 넓힘. lg는 색 머리 안의 48px
const SIZES = {
    md: 'h-11 px-[22px]',
    sm: "relative h-9 px-3 before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
    lg: 'h-12 px-6',
}

// outline은 회색 면을 쓰지 않는 커뮤니티 전용(DESIGN.md The Community Thread Rule).
// cover·coverLine은 색 머리 안에서만. 머리 변수(--mb-head-btn 등)가 밝은 머리·어두운 머리를 정함
const VARIANTS = {
    primary: 'bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover',
    secondary: 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3',
    outline: 'border border-mb-outline bg-mb-surface text-mb-text hover:border-mb-text',
    danger: 'bg-mb-surface-2 text-mb-danger hover:bg-mb-surface-3',
    ghost: 'text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text',
    cover: 'mb-head-btn bg-mb-head-btn text-mb-head-btn-ink',
    coverLine: 'text-mb-on-cover shadow-[inset_0_0_0_1.5px_var(--mb-on-cover-line)] hover:bg-mb-on-cover-hover',
}

export default function Button({
    variant = 'primary',
    size = 'md',
    to,
    loading = false,
    busy = false,
    disabled = false,
    className = '',
    type = 'button',
    children,
    ...rest
}) {
    // 꺼진 주 단추는 검정을 흐리지 않고 연회색 채움 + 흐린 글자. 저장 중(loading)은 검정 유지.
    // busy는 진행 표시를 단추 안에서 직접 그리는 경우(SubmitButton). 회전 표시 없이 원래 색 그대로 둠
    const dim = busy
        ? ''
        : variant === 'primary' && disabled && !loading
            ? 'disabled:bg-mb-surface-2 disabled:text-mb-text-3'
            : 'disabled:opacity-50'
    const classes = `mb-tap inline-flex ${SIZES[size]} items-center justify-center gap-2 whitespace-nowrap rounded-full text-title font-semibold disabled:cursor-not-allowed ${dim} ${VARIANTS[variant]} ${className}`

    if (to) {
        return (
            <Link to={to} className={classes} {...rest}>
                {children}
            </Link>
        )
    }

    return (
        <button type={type} disabled={disabled || loading} className={classes} {...rest}>
            {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {children}
        </button>
    )
}
