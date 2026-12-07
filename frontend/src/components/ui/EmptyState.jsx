import Button from './Button'

export default function EmptyState({ title, description, actionLabel, onAction, actionTo, className = '' }) {
    return (
        <div className={`flex flex-col items-center rounded-lg bg-mb-surface px-4 py-10 text-center ${className}`}>
            <p className="font-semibold text-mb-text">{title}</p>
            {description && <p className="mt-1 text-sm text-mb-text-2">{description}</p>}
            {actionLabel && (
                <Button className="mt-4" to={actionTo} onClick={onAction}>{actionLabel}</Button>
            )}
        </div>
    )
}
