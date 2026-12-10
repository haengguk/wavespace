import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'

// sm은 보이는 높이 36px이고, 눌리는 영역은 가상 요소로 44px까지 넓힘. lg는 색 머리 안의 48px
const SIZES = {
    md: 'h-11 px-[22px]',
    sm: "relative h-9 px-3 before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
    lg: 'h-12 px-6',
}

// cover·coverLine은 색 머리 안에서만. 머리 변수(--mb-head-btn 등)가 밝은 머리·어두운 머리를 정함
const VARIANTS = {
    primary: 'bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover',
    secondary: 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3',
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
    disabled = false,
    className = '',
    type = 'button',
    children,
    ...rest
}) {
    const classes = `mb-tap inline-flex ${SIZES[size]} items-center justify-center gap-2 whitespace-nowrap rounded-full text-title font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`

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
