// items: [{ label, value }] — 값이 비면 렌더하지 않음. 모바일에서도 2열로 압축해 세로 스크롤 절감
export default function InfoGrid({ items, single = false, className = '' }) {
    const visible = items.filter((item) => item.value !== undefined && item.value !== null && item.value !== '')
    if (visible.length === 0) return null

    return (
        <dl className={`grid gap-x-4 sm:gap-x-6 ${single ? 'grid-cols-1' : 'grid-cols-2'} ${className}`}>
            {visible.map((item) => (
                <div
                    key={item.label}
                    className={`border-b border-mb-border py-2.5 sm:py-3 ${single ? 'flex items-baseline justify-between gap-4' : 'flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4'}`}
                >
                    <dt className="text-sm font-semibold text-mb-text sm:text-body">{item.label}</dt>
                    <dd className={`min-w-0 text-sm text-mb-text-2 [overflow-wrap:anywhere] sm:text-body ${single ? 'text-right' : 'sm:text-right'}`}>{item.value}</dd>
                </div>
            ))}
        </dl>
    )
}
