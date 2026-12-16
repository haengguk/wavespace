import { formatCount, formatShare } from '../../../utils/adminStats'
import { LIST_COLUMNS } from './Meter'

// items: [{ key, label, detail?, count, of?, ratio?, note? }]. of가 있으면 비율 막대(분모가 항목마다 다를 수 있음),
// 없으면 가장 큰 값을 꽉 찬 막대로 보는 개수 막대. 값은 늘 글자로 함께 적어 막대 길이만으로 읽지 않게 함.
// ofNoun은 비율 막대 아래 "N명 중 M명"의 단위. detail은 이름이 같은 줄을 구분하는 말로, 이름 열이 좁아도 잘리지 않게 이름 아래 둘째 줄.
// note는 막대 아래 줄 끝에 덧붙이는 짧은 글(참여 인원 등)
export default function BarList({ items, noun = '', ofNoun = '명', emptyText, className = '' }) {
    const shares = items.some((item) => item.of !== undefined)
    const max = items.reduce((best, item) => Math.max(best, item.count), 0)

    if (!shares && max === 0) {
        return <p className={`py-6 text-center text-sm text-mb-text-2 ${className}`}>{emptyText}</p>
    }

    return (
        <ul className={`${LIST_COLUMNS} gap-y-2.5 ${className}`}>
            {items.map((item) => {
                const fill = shares ? (item.of > 0 ? item.count / item.of : 0) : item.count / max
                const value = shares ? formatShare(item) : `${formatCount(item.count)}${noun}`
                const under = [
                    shares && item.ratio != null && `${formatCount(item.of)}${ofNoun} 중 ${formatCount(item.count)}${ofNoun}`,
                    item.note,
                ].filter(Boolean)
                return (
                    <li key={item.key} className="col-span-3 grid grid-cols-subgrid items-center gap-y-3 text-sm">
                        <span className="truncate text-mb-text" title={item.label}>{item.label}</span>
                        {item.detail && <span className="col-start-1 row-start-2 -mt-1.5 truncate text-mb-text-2" title={item.detail}>{item.detail}</span>}
                        <span aria-hidden="true" className="relative col-start-2 row-start-1 h-2 overflow-hidden rounded-sm bg-[var(--mb-viz-track)]">
                            {fill > 0 && (
                                <span className="absolute inset-y-0 left-0 rounded-sm bg-mb-accent" style={{ width: `${Math.max(fill * 100, 2)}%` }} />
                            )}
                        </span>
                        <span className="col-start-3 row-start-1 min-w-[3.5rem] whitespace-nowrap text-right tabular-nums text-mb-text">
                            {value}
                            {under.length > 0 && <span className="sr-only"> ({under.join(', ')})</span>}
                        </span>
                        {under.length > 0 && (
                            <span aria-hidden="true" className="col-start-2 col-end-4 row-start-2 -mt-1.5 text-sm tabular-nums text-mb-text-2">
                                {under.join(' · ')}
                            </span>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}
