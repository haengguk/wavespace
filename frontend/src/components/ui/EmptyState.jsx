import Button from './Button'

export default function EmptyState({ icon, title, description, actionLabel, onAction, actionTo, className = '' }) {
    return (
        <div className={`flex flex-col items-center rounded-lg border border-dashed border-mb-border bg-mb-surface px-4 py-10 text-center ${className}`}>
            {icon && (
                <div aria-hidden="true" className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text-2">
                    {icon}
                </div>
            )}
            <p className="font-semibold text-mb-text">{title}</p>
            {description && <p className="mt-1 text-sm text-mb-text-2">{description}</p>}
            {actionLabel && (
                <Button className="mt-4" to={actionTo} onClick={onAction}>{actionLabel}</Button>
            )}
        </div>
    )
}
