import { AlertCircle } from 'lucide-react'

export default function ErrorNotice({ children, className = '', id }) {
    if (!children) return null
    return (
        <p id={id} role="alert" className={`mb-fade-in flex items-start gap-1.5 text-sm font-medium text-mb-danger ${className}`}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{children}</span>
        </p>
    )
}
