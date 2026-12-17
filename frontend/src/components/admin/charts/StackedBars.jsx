import { useState } from 'react'
import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import ChartLive from './ChartLive'
import ChartTooltip from './ChartTooltip'
import TimeAxis from './TimeAxis'
import useChartCursor from './useChartCursor'
import useElementWidth from './useElementWidth'
import { barPath, barWidthFor, bucketLabel, bucketNoun } from './timeSeries'

const PLOT_HEIGHT = 120
const GAP = 2
const MIN_SEGMENT = 2
const ZERO_MARK = 2
const TIP_GAP = 8

// 한 칸의 조각 자리(아래부터). 조각 사이 2px 틈을 빼고 나눔. 아주 작은 칸도 조각마다 2px는 보이도록 칸을 키움(눈금 오차보다 조각이 사라지는 쪽이 나쁨).
// 2px로 올린 작은 조각만큼 나머지 조각에서 비례로 덜어 칸 높이(=맨 위 선)를 넘지 않음
function segmentsOf(values, total, max, height) {
    const parts = values.map((value, part) => ({ value, part })).filter((item) => item.value > 0)
    const floor = parts.length * MIN_SEGMENT + (parts.length - 1) * GAP
    const column = Math.max((total / max) * height, floor)
    const room = column - (parts.length - 1) * GAP
    const small = (value) => (value / total) * room < MIN_SEGMENT
    const smallCount = parts.filter((item) => small(item.value)).length
    const bigTotal = parts.reduce((sum, item) => (small(item.value) ? sum : sum + item.value), 0)
    const bigRoom = room - smallCount * MIN_SEGMENT
    let bottom = height
    return parts.map(({ value, part }) => {
        const size = small(value) ? MIN_SEGMENT : (value / bigTotal) * bigRoom
        const y = bottom - size
        bottom = y - GAP
        return { part, y, size }
    })
}

// series: [{ key, label, tone, points: [{ date, value }] }]. 모든 계열의 날짜가 같은 순서.
// 아래부터 series 순서로 쌓고 맨 위 조각만 4px 둥글게. 범례가 계열 이름과 기간 합계를 함께 보여 주므로 조각마다 글자는 달지 않음
export default function StackedBars({ title, series, unit = 'DAY', noun = '', periodLabel, emptyText, height = PLOT_HEIGHT }) {
    const [plot, setPlot] = useState(null)
    const width = useElementWidth(plot)
    const dates = series[0]?.points.map((point) => point.date) ?? []
    const count = dates.length
    const { active, targetProps, focused } = useChartCursor({ count, container: plot?.parentElement })

    const columns = dates.map((date, index) => {
        const values = series.map((item) => item.points[index]?.value ?? 0)
        return { date, values, total: values.reduce((sum, value) => sum + value, 0) }
    })
    const totals = series.map((_, index) => columns.reduce((sum, column) => sum + column.values[index], 0))
    const max = columns.reduce((best, column) => Math.max(best, column.total), 0)

    if (max === 0) {
        return <p className="flex items-center justify-center text-center text-sm text-mb-text-2" style={{ height: height + 60 }}>{emptyText}</p>
    }

    const peak = columns.find((column) => column.total === max)
    const valueText = (value) => `${formatCount(value)}${noun}`
    const summary = `${title}: ${periodLabel} 동안 ${series.map((item, index) => `${item.label} ${valueText(totals[index])}`).join(', ')}, `
        + `가장 많은 ${bucketNoun(unit)} ${bucketLabel(peak.date, unit)} ${valueText(max)}`

    const slot = count ? width / count : 0
    const barWidth = barWidthFor(slot)
    const tipColumn = active == null ? null : columns[active]
    const tipTitle = tipColumn && `${bucketLabel(tipColumn.date, unit)} · 합계 ${valueText(tipColumn.total)}`
    // 말풍선 줄은 막대에 쌓인 순서 그대로 위에서 아래로(맨 위 조각이 첫 줄)
    const tipRows = tipColumn && series.map((item, index) => ({
        key: item.key,
        label: item.label,
        value: valueText(tipColumn.values[index]),
        color: item.tone.fill,
    })).reverse()
    const liveText = focused && tipColumn && `${tipTitle}, ${tipRows.map((row) => `${row.label} ${row.value}`).join(', ')}`

    return (
        <div>
            {/* 말풍선은 플롯 아래 시간 축을 덮지 않도록 위로 자라며, 그동안 최대값 글자는 비켜 줌 */}
            <div aria-hidden="true" className={`h-6 text-sm tabular-nums text-mb-text-2 transition-opacity ${active == null ? '' : 'opacity-0'}`}>{formatCount(max)}</div>
            <div className="relative">
                <ChartTooltip
                    index={active}
                    center={active == null ? 0 : (active + 0.5) * slot}
                    beside={barWidth / 2 + TIP_GAP}
                    width={width}
                    swatch="square"
                    className="bottom-0"
                    title={tipTitle}
                    rows={tipRows}
                />
                <ChartLive text={liveText} />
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
                            {columns.map((column, index) => {
                                const x = index * slot + (slot - barWidth) / 2
                                if (column.total === 0) {
                                    return <rect key={column.date} x={x} y={height - ZERO_MARK} width={barWidth} height={ZERO_MARK} fill="var(--mb-viz-zero)" />
                                }
                                const segments = segmentsOf(column.values, column.total, max, height)
                                return (
                                    <g key={column.date} opacity={active == null || active === index ? 1 : 0.35}>
                                        {segments.map(({ part, y, size }, order) => {
                                            const { key, tone } = series[part]
                                            return order === segments.length - 1
                                                ? <path key={key} d={barPath(x, y, barWidth, size)} fill={tone.fill} />
                                                : <rect key={key} x={x} y={y} width={barWidth} height={size} fill={tone.fill} />
                                        })}
                                    </g>
                                )
                            })}
                        </svg>
                    )}
                </div>
            </div>
            <TimeAxis dates={dates} unit={unit} />
            <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-mb-text">
                {series.map((item, index) => (
                    <li key={item.key} className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: item.tone.fill }} />
                        {item.label}
                        <span className="tabular-nums text-mb-text-2">{valueText(totals[index])}</span>
                    </li>
                ))}
            </ul>
            <ChartTable
                caption={`${title} ${unit === 'WEEK' ? '주별' : '날짜별'} 값`}
                columns={[unit === 'WEEK' ? '주' : '날짜', ...series.map((item) => item.label), '합계']}
                rows={columns.map((column) => ({
                    key: column.date,
                    cells: [bucketLabel(column.date, unit), ...column.values.map(valueText), valueText(column.total)],
                }))}
            />
        </div>
    )
}
