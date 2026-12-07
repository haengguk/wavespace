// items: [{ label, value }] — 값이 비면 렌더하지 않는다.
export default function InfoGrid({ items, single = false, className = '' }) {
    const visible = items.filter((item) => item.value !== undefined && item.value !== null && item.value !== '')
    if (visible.length === 0) return null

    return (
        <dl className={`grid grid-cols-1 gap-x-6 ${single ? '' : 'sm:grid-cols-2'} ${className}`}>
            {visible.map((item) => (
                <div key={item.label} className="flex items-baseline justify-between gap-4 border-b border-mb-border py-3">
                    <dt className="font-semibold text-mb-text">{item.label}</dt>
                    <dd className="text-right text-mb-text-2">{item.value}</dd>
                </div>
            ))}
        </dl>
    )
}
