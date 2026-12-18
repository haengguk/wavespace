import { useState } from 'react'
import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import ChartLive from './ChartLive'
import ChartTooltip from './ChartTooltip'
import TimeAxis from './TimeAxis'
import useChartCursor from './useChartCursor'
import useElementWidth from './useElementWidth'
import { barPath, barWidthFor, bucketLabel, bucketNoun, seriesAmount, seriesStats } from './timeSeries'

const PLOT_HEIGHT = 96
const ZERO_MARK = 2

// points: [{ date, value }]. value가 null이면 기록 전이라 빈칸(0과 구분).
// 하루 0~3건이 대부분이라 선 대신 막대, 0인 날은 회색 2px 자국. 차트 전체가 탭 한 칸이고 화살표로 막대를 옮겨 다님.
// heading=false는 ChartCard 안에서 카드 머리가 제목·합계를 맡을 때
export default function BarSeries({
    title,
    points,
    unit = 'DAY',
    noun,
    periodLabel,
    aggregate = 'sum',
    emptyText,
    note,
    height = PLOT_HEIGHT,
    heading = true,
}) {
    const [plot, setPlot] = useState(null)
    const width = useElementWidth(plot)
    const count = points.length
    const { active: shown, targetProps, focused } = useChartCursor({ count, container: plot?.parentElement })
    const { max, peak } = seriesStats(points)
    const empty = max === 0
    const amount = seriesAmount({ points, unit, noun, aggregate })
    const summary = empty
        ? `${title}: ${emptyText}`
        : `${title}: ${periodLabel} 동안 ${amount}, 가장 많은 ${bucketNoun(unit)} ${bucketLabel(peak.date, unit)} ${formatCount(max)}${noun}`

    const slot = count ? width / count : 0
    const barWidth = barWidthFor(slot)

    const header = heading && (
        <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-title font-semibold text-mb-text">{title}</h3>
            {!empty && <span className="text-sm tabular-nums text-mb-text-2">{amount}</span>}
        </div>
    )

    if (empty) {
        return (
            <div>
                {header}
                <p className="flex items-center justify-center text-center text-sm text-mb-text-2" style={{ height: height + 60 }}>
                    {emptyText}
                </p>
                {note}
            </div>
        )
    }

    const tipPoint = shown == null ? null : points[shown]
    const tipText = tipPoint && `${bucketLabel(tipPoint.date, unit)} · ${tipPoint.value == null ? '기록 전' : `${formatCount(tipPoint.value)}${noun}`}`

    return (
        <div>
            {header}
            {/* 최대값 라벨과 말풍선은 플롯 위 띠 안에만 두어 막대 꼭대기를 가리지 않음 */}
            <div className={`relative h-7 ${heading ? 'mt-2' : ''}`}>
                <span aria-hidden="true" className={`absolute left-0 top-0 text-sm tabular-nums text-mb-text-2 transition-opacity ${shown == null ? '' : 'opacity-0'}`}>
                    {formatCount(max)}
                </span>
                <ChartTooltip
                    index={shown}
                    center={shown == null ? 0 : (shown + 0.5) * slot}
                    width={width}
                    className="top-0"
                    title={tipText}
                />
                <ChartLive text={focused && tipText} />
            </div>
            <div>
                <div
                    ref={setPlot}
                    role="img"
                    aria-label={summary}
                    {...targetProps}
                    className="relative cursor-default rounded-sm"
                    style={{ height }}
                >
                    {width > 0 && (
                        <svg width={width} height={height} aria-hidden="true" className="block overflow-visible">
                            <line x1="0" x2={width} y1="0.5" y2="0.5" stroke="var(--mb-viz-grid)" />
                            {points.map((point, index) => {
                                if (point.value == null) return null
                                const x = index * slot + (slot - barWidth) / 2
                                if (point.value === 0) {
                                    return <rect key={point.date} x={x} y={height - ZERO_MARK} width={barWidth} height={ZERO_MARK} fill="var(--mb-viz-zero)" />
                                }
                                const barHeight = Math.max((point.value / max) * height, 3)
                                return (
                                    <path
                                        key={point.date}
                                        d={barPath(x, height - barHeight, barWidth, barHeight)}
                                        fill="var(--mb-accent)"
                                        fillOpacity={shown == null || index === shown ? 1 : 0.35}
                                    />
                                )
                            })}
                        </svg>
                    )}
                </div>
                <TimeAxis dates={points.map((point) => point.date)} unit={unit} />
            </div>
            {note}
            <ChartTable
                caption={`${title} ${unit === 'WEEK' ? '주별' : '날짜별'} 값`}
                columns={[unit === 'WEEK' ? '주' : '날짜', '값']}
                rows={points.map((point) => ({
                    key: point.date,
                    cells: [bucketLabel(point.date, unit), point.value == null ? '기록 전' : `${formatCount(point.value)}${noun}`],
                }))}
            />
        </div>
    )
}
