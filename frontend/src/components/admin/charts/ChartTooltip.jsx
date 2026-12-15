import { useLayoutEffect, useRef } from 'react'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 차트 공용 말풍선. 표시 대상 가운데(center)에 맞추되 차트 폭(width) 안으로 가둠.
// 대상끼리 이어서 옮겨 갈 때만 방향 전환 모션(.mb-tip[data-dir]). 값은 표에도 있으므로 낭독기에는 숨김.
// 세로 자리는 감싼 칸이 정함(className). rows가 있으면 줄마다 견본 + 값 + 이름(선 차트는 짧은 선, 막대는 네모).
// beside(px)를 주면 가운데 대신 대상 오른쪽 옆, 자리가 모자라면 왼쪽 옆. 여러 줄 말풍선이 가리키는 막대를 덮지 않게 함
export default function ChartTooltip({ index, center, width, title, rows, swatch = 'line', beside, style, className = '' }) {
    const ref = useRef(null)
    const previousRef = useRef(null)

    useLayoutEffect(() => {
        const tip = ref.current
        if (!tip || index == null) {
            previousRef.current = null
            return
        }
        const tipWidth = tip.offsetWidth
        let left = center - tipWidth / 2
        if (beside != null) left = center + beside + tipWidth <= width ? center + beside : center - beside - tipWidth
        left = clamp(left, 0, Math.max(width - tipWidth, 0))
        const previous = previousRef.current
        if (previous == null || previous === index) delete tip.dataset.dir
        else tip.dataset.dir = index > previous ? 'next' : 'prev'
        tip.style.left = `${left}px`
        previousRef.current = index
    }, [index, center, width, title, beside])

    if (index == null) return null

    if (!rows) {
        return (
            <div
                ref={ref}
                aria-hidden="true"
                style={style}
                className={`mb-tip pointer-events-none absolute z-10 h-6 whitespace-nowrap rounded-md bg-mb-text px-2 text-sm leading-6 tabular-nums text-mb-accent-ink ${className}`}
            >
                {title}
            </div>
        )
    }

    return (
        <div
            ref={ref}
            aria-hidden="true"
            style={style}
            className={`mb-tip pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-mb-text px-2.5 py-2 text-sm tabular-nums text-mb-accent-ink ${className}`}
        >
            <p className="opacity-70">{title}</p>
            <ul className="mt-1 space-y-0.5">
                {rows.map((row) => (
                    <li key={row.key} className="flex items-center gap-2">
                        {/* 검정 계열 견본도 어두운 말풍선 위에서 보이도록 옅은 흰 테두리 */}
                        <span
                            className={`shrink-0 ring-1 ring-white/40 ${swatch === 'square' ? 'h-2.5 w-2.5 rounded-sm' : 'h-[3px] w-3 rounded-full'}`}
                            style={{ background: row.color }}
                        />
                        <span className="font-semibold">{row.value}</span>
                        <span className="opacity-70">{row.label}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}
