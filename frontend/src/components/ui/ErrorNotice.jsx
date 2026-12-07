export default function ErrorNotice({ children, className = '', id }) {
    if (!children) return null
    return (
        <p id={id} role="alert" className={`text-sm text-mb-danger ${className}`}>
            {children}
        </p>
    )
}
