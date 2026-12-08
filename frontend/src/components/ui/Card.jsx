export default function Card({ padded = true, className = '', children, ...rest }) {
    return (
        <div className={`rounded-lg border border-mb-border/80 bg-mb-surface ${padded ? 'p-4' : ''} ${className}`} {...rest}>
            {children}
        </div>
    )
}
