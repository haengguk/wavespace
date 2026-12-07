import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { formatCount, formatMonthDay } from '../../../utils/adminStats'

const PLOT_HEIGHT = 96
const MAX_BAR_WIDTH = 28
const RADIUS = 4
const ZERO_MARK = 2

const bucketLabel = (date, unit) => (unit === 'WEEK' ? `${formatMonthDay(date)} 주` : formatMonthDay(date))

// 위 모서리만 둥근 막대. 반지름보다 낮은 막대는 사각형
const barPath = (x, y, width, height) => {
    const r = Math.min(RADIUS, width / 2, height / 2)
    const bottom = y + height
    return `M${x},${bottom}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${bottom}Z`
}

// 빈 상태에서 값이 생기면 그때 붙는 요소를 재야 하므로 콜백 ref로 받음
function useWidth(node) {
    const [width, setWidth] = useState(0)
    useLayoutEffect(() => {
        if (!node) return undefined
        const observer = new ResizeObserver(() => setWidth(node.clientWidth))
        observer.observe(node)
        return () => observer.disconnect()
    }, [node])
    return node ? width : 0
}

// points: [{ date, value }]. value가 null이면 기록 전이라 빈칸(0과 구분).
// 하루 0~3건이 대부분이라 선 대신 막대, 0인 날은 회색 2px 자국. 차트 전체가 탭 한 칸이고 화살표로 막대를 옮겨 다님
export default function BarSeries({ title, points, unit = 'DAY', noun, periodLabel, aggregate = 'sum', emptyText, note }) {
    const [plot, setPlot] = useState(null)
    const tipRef = useRef(null)
    // 말풍선이 막대 사이를 이어서 옮겨 갈 때만 히스토그램 툴팁과 같은 스프링
    const previousRef = useRef(null)
    const width = useWidth(plot)
    const [active, setActive] = useState(null)

    const count = points.length
    const recorded = points.filter((point) => point.value != null)
    const max = recorded.reduce((best, point) => Math.max(best, point.value), 0)
    const total = recorded.reduce((sum, point) => sum + point.value, 0)
    const empty = max === 0
    const peak = recorded.find((point) => point.value === max)
    const average = recorded.length ? Math.round((total / recorded.length) * 10) / 10 : 0
    const amount = aggregate === 'average'
        ? `${unit === 'WEEK' ? '주' : '하루'} 평균 ${average}${noun}`
        : `${formatCount(total)}${noun}`
    const summary = empty
        ? `${title}: ${emptyText}`
        : `${title}: ${periodLabel} 동안 ${amount}, 가장 많은 ${unit === 'WEEK' ? '주' : '날'} ${bucketLabel(peak.date, unit)} ${formatCount(max)}${noun}`

    const slot = count ? width / count : 0
    const barWidth = Math.max(2, Math.min(slot * 0.72, MAX_BAR_WIDTH))
    const shown = active != null && active < count ? active : null

    // 말풍선은 막대 위 띠에 두고 차트 폭 안으로 가둠
    useLayoutEffect(() => {
        const tip = tipRef.current
        if (!tip || shown == null) {
            previousRef.current = null
            return
        }
        const center = (shown + 0.5) * slot
        const left = Math.min(Math.max(center - tip.offsetWidth / 2, 0), Math.max(width - tip.offsetWidth, 0))
        const previous = previousRef.current
        if (previous == null || previous === shown) delete tip.dataset.dir
        else tip.dataset.dir = shown > previous ? 'next' : 'prev'
        tip.style.left = `${left}px`
        previousRef.current = shown
    }, [shown, slot, width])

    useEffect(() => {
        if (shown == null) return undefined
        const onOutside = (event) => {
            if (!plot?.parentElement?.contains(event.target)) setActive(null)
        }
        document.addEventListener('pointerdown', onOutside)
        return () => document.removeEventListener('pointerdown', onOutside)
    }, [shown, plot])

    const indexAt = (event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        return Math.min(Math.max(Math.floor(((event.clientX - rect.left) / rect.width) * count), 0), count - 1)
    }

    const handleKeyDown = (event) => {
        if (event.key === 'Escape') {
            setActive(null)
            return
        }
        const current = shown ?? count - 1
        const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: count - 1 }[event.key]
        if (next === undefined) return
        event.preventDefault()
        setActive(Math.min(Math.max(next, 0), count - 1))
    }

    const axis = count > 0 ? [0, Math.floor((count - 1) / 2), count - 1] : []
    const axisText = (index) => {
        if (index === count - 1) return unit === 'WEEK' ? '이번 주' : '오늘'
        return bucketLabel(points[index].date, unit)
    }

    const header = (
        <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-title font-semibold text-mb-text">{title}</h3>
            {!empty && <span className="text-sm tabular-nums text-mb-text-2">{amount}</span>}
        </div>
    )

    if (empty) {
        return (
            <div>
                {header}
                <p className="flex items-center justify-center text-center text-sm text-mb-text-2" style={{ height: PLOT_HEIGHT + 60 }}>
                    {emptyText}
                </p>
                {note}
            </div>
        )
    }

    const tipPoint = shown == null ? null : points[shown]

    return (
        <div>
            {header}
            {/* 최대값 라벨과 말풍선은 플롯 위 띠 안에만 두어 막대 꼭대기를 가리지 않음 */}
            <div className="relative mt-2 h-7">
                <span aria-hidden="true" className={`absolute left-0 top-0 text-sm tabular-nums text-mb-text-2 transition-opacity ${shown == null ? '' : 'opacity-0'}`}>
                    {formatCount(max)}
                </span>
                {tipPoint && (
                    <div
                        ref={tipRef}
                        aria-hidden="true"
                        className="mb-tip pointer-events-none absolute top-0 z-10 h-6 whitespace-nowrap rounded-md bg-mb-text px-2 text-sm leading-6 tabular-nums text-white"
                    >
                        {bucketLabel(tipPoint.date, unit)} · {tipPoint.value == null ? '기록 전' : `${formatCount(tipPoint.value)}${noun}`}
                    </div>
                )}
            </div>
            <div>
                <div
                    ref={setPlot}
                    role="img"
                    aria-label={summary}
                    tabIndex={0}
                    onFocus={() => setActive((current) => current ?? count - 1)}
                    onBlur={() => setActive(null)}
                    onKeyDown={handleKeyDown}
                    onPointerMove={(event) => { if (event.pointerType === 'mouse') setActive(indexAt(event)) }}
                    onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
                    onPointerDown={(event) => { if (event.pointerType !== 'mouse') setActive(indexAt(event)) }}
                    className="relative cursor-default rounded-sm"
                    style={{ height: PLOT_HEIGHT }}
                >
                    {width > 0 && (
                        <svg width={width} height={PLOT_HEIGHT} aria-hidden="true" className="block overflow-visible">
                            <line x1="0" x2={width} y1="0.5" y2="0.5" stroke="var(--mb-border)" />
                            {points.map((point, index) => {
                                if (point.value == null) return null
                                const x = index * slot + (slot - barWidth) / 2
                                if (point.value === 0) {
                                    return <rect key={point.date} x={x} y={PLOT_HEIGHT - ZERO_MARK} width={barWidth} height={ZERO_MARK} fill="var(--mb-border)" />
                                }
                                const height = Math.max((point.value / max) * PLOT_HEIGHT, 3)
                                return (
                                    <path
                                        key={point.date}
                                        d={barPath(x, PLOT_HEIGHT - height, barWidth, height)}
                                        fill="var(--mb-accent)"
                                        fillOpacity={shown == null || index === shown ? 1 : 0.35}
                                    />
                                )
                            })}
                        </svg>
                    )}
                </div>
                <div aria-hidden="true" className="relative mt-1 h-5 text-sm text-mb-text-2">
                    {axis.map((index, position) => (
                        <span
                            key={position}
                            className="absolute top-0 whitespace-nowrap"
                            style={position === 0
                                ? { left: 0 }
                                : position === 2
                                    ? { right: 0 }
                                    : { left: `${((index + 0.5) / count) * 100}%`, transform: 'translateX(-50%)' }}
                        >
                            {axisText(index)}
                        </span>
                    ))}
                </div>
            </div>
            {note}
            <table className="sr-only">
                <caption>{title} {unit === 'WEEK' ? '주별' : '날짜별'} 값</caption>
                <thead>
                    <tr><th scope="col">{unit === 'WEEK' ? '주' : '날짜'}</th><th scope="col">값</th></tr>
                </thead>
                <tbody>
                    {points.map((point) => (
                        <tr key={point.date}>
                            <th scope="row">{bucketLabel(point.date, unit)}</th>
                            <td>{point.value == null ? '기록 전' : `${point.value}${noun}`}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}
