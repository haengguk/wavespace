import { Link } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'

// sm은 보이는 높이 36px이고, 눌리는 영역은 가상 요소로 44px까지 넓힌다.
const SIZES = {
    md: 'h-11 px-4',
    sm: "relative h-9 px-3 before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
}

const VARIANTS = {
    primary: 'bg-mb-accent text-white hover:bg-mb-accent-hover',
    secondary: 'border border-mb-border bg-mb-surface text-mb-text hover:bg-mb-surface-2',
    danger: 'border border-mb-border bg-mb-surface text-mb-danger hover:bg-mb-surface-2',
    ghost: 'text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text',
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
    const classes = `inline-flex ${SIZES[size]} items-center justify-center gap-2 rounded-lg text-title font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`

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
