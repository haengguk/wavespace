import { AlertCircle } from 'lucide-react'

// live=false: 같은 실패를 이미 다른 자리에서 알린 경우. 글자는 보이되 낭독기에 다시 끼어들지 않음
export default function ErrorNotice({ children, className = '', id, truncate = false, live = true }) {
    if (!children) return null
    return (
        <p id={id} role={live ? 'alert' : undefined} className={`mb-fade-in flex min-w-0 items-start gap-1.5 text-sm font-medium text-mb-danger ${className}`}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={truncate ? 'min-w-0 truncate' : 'min-w-0'}>{children}</span>
        </p>
    )
}
