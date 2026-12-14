import { formatCount, formatShare } from '../../../utils/adminStats'

// items: [{ key, label, count, of?, ratio? }]. of가 있으면 비율 막대(분모가 항목마다 다를 수 있음),
// 없으면 가장 큰 값을 꽉 찬 막대로 보는 개수 막대. 값은 늘 글자로 함께 적어 막대 길이만으로 읽지 않게 함.
// ofNoun은 비율 막대 아래 "N명 중 M명"의 단위
export default function BarList({ items, noun = '', ofNoun = '명', emptyText, className = '' }) {
    const shares = items.some((item) => item.of !== undefined)
    const max = items.reduce((best, item) => Math.max(best, item.count), 0)

    if (!shares && max === 0) {
        return <p className={`py-6 text-center text-sm text-mb-text-2 ${className}`}>{emptyText}</p>
    }

    return (
        <ul className={`space-y-2.5 ${className}`}>
            {items.map((item) => {
                const fill = shares ? (item.of > 0 ? item.count / item.of : 0) : item.count / max
                const value = shares ? formatShare(item) : `${formatCount(item.count)}${noun}`
                return (
                    <li key={item.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-sm">
                        <span className="truncate text-mb-text" title={item.label}>{item.label}</span>
                        <span aria-hidden="true" className="relative h-2 overflow-hidden rounded-sm bg-[var(--mb-viz-track)]">
                            {fill > 0 && (
                                <span className="absolute inset-y-0 left-0 rounded-sm bg-mb-accent" style={{ width: `${Math.max(fill * 100, 2)}%` }} />
                            )}
                        </span>
                        <span className="text-right tabular-nums text-mb-text">
                            {value}
                            {shares && item.ratio != null && <span className="sr-only"> ({item.of}{ofNoun} 중 {item.count}{ofNoun})</span>}
                        </span>
                        {shares && item.ratio != null && (
                            <span aria-hidden="true" className="col-start-2 -mt-1.5 text-sm text-mb-text-2">{item.of}{ofNoun} 중 {item.count}{ofNoun}</span>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}
