import { useLayoutEffect, useRef } from 'react'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 차트 공용 말풍선. 표시 대상 가운데(center)에 맞추되 차트 폭(width) 안으로 가둠.
// 대상끼리 이어서 옮겨 갈 때만 방향 전환 모션(.mb-tip[data-dir]). 값은 표에도 있으므로 낭독기에는 숨김.
// 세로 자리는 감싼 칸이 정함(className). rows가 있으면 줄마다 짧은 선 견본 + 값 + 이름
export default function ChartTooltip({ index, center, width, title, rows, className = '' }) {
    const ref = useRef(null)
    const previousRef = useRef(null)

    useLayoutEffect(() => {
        const tip = ref.current
        if (!tip || index == null) {
            previousRef.current = null
            return
        }
        const left = clamp(center - tip.offsetWidth / 2, 0, Math.max(width - tip.offsetWidth, 0))
        const previous = previousRef.current
        if (previous == null || previous === index) delete tip.dataset.dir
        else tip.dataset.dir = index > previous ? 'next' : 'prev'
        tip.style.left = `${left}px`
        previousRef.current = index
    }, [index, center, width, title])

    if (index == null) return null

    if (!rows) {
        return (
            <div
                ref={ref}
                aria-hidden="true"
                className={`mb-tip pointer-events-none absolute z-10 h-6 whitespace-nowrap rounded-md bg-mb-text px-2 text-sm leading-6 tabular-nums text-white ${className}`}
            >
                {title}
            </div>
        )
    }

    return (
        <div
            ref={ref}
            aria-hidden="true"
            className={`mb-tip pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-mb-text px-2.5 py-2 text-sm tabular-nums text-white ${className}`}
        >
            <p className="text-white/70">{title}</p>
            <ul className="mt-1 space-y-0.5">
                {rows.map((row) => (
                    <li key={row.key} className="flex items-center gap-2">
                        {/* 검정 계열 견본도 어두운 말풍선 위에서 보이도록 옅은 흰 테두리 */}
                        <span className="h-[3px] w-3 shrink-0 rounded-full ring-1 ring-white/40" style={{ background: row.color }} />
                        <span className="font-semibold">{row.value}</span>
                        <span className="text-white/70">{row.label}</span>
                    </li>
                ))}
            </ul>
        </div>
    )
}
