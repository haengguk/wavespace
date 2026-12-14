import { useState } from 'react'
import { formatCount, formatMonthDay } from '../../../utils/adminStats'
import ChartTooltip from './ChartTooltip'
import useChartCursor from './useChartCursor'
import useElementWidth from './useElementWidth'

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

// points: [{ date, value }]. value가 null이면 기록 전이라 빈칸(0과 구분).
// 하루 0~3건이 대부분이라 선 대신 막대, 0인 날은 회색 2px 자국. 차트 전체가 탭 한 칸이고 화살표로 막대를 옮겨 다님
export default function BarSeries({ title, points, unit = 'DAY', noun, periodLabel, aggregate = 'sum', emptyText, note }) {
    const [plot, setPlot] = useState(null)
    const width = useElementWidth(plot)
    const count = points.length
    const { active: shown, targetProps } = useChartCursor({ count, container: plot?.parentElement })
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
                <ChartTooltip
                    index={shown}
                    center={shown == null ? 0 : (shown + 0.5) * slot}
                    width={width}
                    className="top-0"
                    title={tipPoint && `${bucketLabel(tipPoint.date, unit)} · ${tipPoint.value == null ? '기록 전' : `${formatCount(tipPoint.value)}${noun}`}`}
                />
            </div>
            <div>
                <div
                    ref={setPlot}
                    role="img"
                    aria-label={summary}
                    {...targetProps}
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
