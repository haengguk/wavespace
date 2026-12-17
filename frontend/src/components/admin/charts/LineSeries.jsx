import { useState } from 'react'
import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import ChartLive from './ChartLive'
import ChartTooltip from './ChartTooltip'
import TimeAxis from './TimeAxis'
import useChartCursor from './useChartCursor'
import useElementWidth from './useElementWidth'
import { bucketLabel, bucketNoun } from './timeSeries'

const PLOT_HEIGHT = 120
// 끝점 반지름 4px + 바탕색 고리 2px가 위아래로 잘리지 않을 여백
const PAD = 6
// 칸이 이보다 좁으면 점은 떨어진 점과 고른 점만(휴대폰에서 30칸이 점으로 덮이지 않게)
const DOT_FROM = 16

const formatValue = (value) => value.toFixed(1)

// 이어진 값끼리만 선으로 잇고, 값이 없는 칸(null)에서 끊음
function segmentsOf(points) {
    const segments = []
    let current = []
    points.forEach((point, index) => {
        if (point.value == null) {
            if (current.length) segments.push(current)
            current = []
            return
        }
        current.push(index)
    })
    if (current.length) segments.push(current)
    return segments
}

// points: [{ date, value, count }]. value는 평균처럼 이어지는 값, 칸에 표본이 없으면 null(0과 구분).
// count는 그 칸의 표본 수로 말풍선과 표에만 씀. domain은 고정 눈금 [아래, 위](평점 0~5처럼 뜻이 정해진 범위).
// baseline: { value, label } 점선 기준선(전체 평균 등). 막대 차트와 같은 커서 규칙(탭 한 칸, 화살표로 이동)
export default function LineSeries({
    title,
    points,
    domain,
    unit = 'DAY',
    noun = '',
    countNoun = '개',
    baseline,
    periodLabel,
    emptyText,
    height = PLOT_HEIGHT,
}) {
    const [plot, setPlot] = useState(null)
    const width = useElementWidth(plot)
    const count = points.length
    const { active: shown, targetProps, focused } = useChartCursor({ count, container: plot?.parentElement })
    const recorded = points.filter((point) => point.value != null)

    if (recorded.length === 0) {
        return (
            <p className="flex items-center justify-center text-center text-sm text-mb-text-2" style={{ height: height + 60 }}>
                {emptyText}
            </p>
        )
    }

    const [low, high] = domain
    const slot = count ? width / count : 0
    const xAt = (index) => (index + 0.5) * slot
    const yAt = (value) => PAD + (1 - (Math.min(Math.max(value, low), high) - low) / (high - low)) * (height - PAD * 2)
    const segments = segmentsOf(points)
    const highest = recorded.reduce((best, point) => (point.value > best.value ? point : best))
    const lowest = recorded.reduce((best, point) => (point.value < best.value ? point : best))
    const summary = `${title}: ${periodLabel} 동안 값이 있는 ${bucketNoun(unit)} ${recorded.length}곳, `
        + `가장 높은 ${bucketNoun(unit)} ${bucketLabel(highest.date, unit)} ${formatValue(highest.value)}${noun}, `
        + `가장 낮은 ${bucketNoun(unit)} ${bucketLabel(lowest.date, unit)} ${formatValue(lowest.value)}${noun}`
        + (baseline?.value != null ? `, ${baseline.label} ${formatValue(baseline.value)}${noun}` : '')

    const tipPoint = shown == null ? null : points[shown]
    const tipText = tipPoint && (tipPoint.value == null
        ? `${bucketLabel(tipPoint.date, unit)} · 없음`
        : `${bucketLabel(tipPoint.date, unit)} · ${formatValue(tipPoint.value)}${noun} · ${formatCount(tipPoint.count)}${countNoun}`)
    const baselineY = baseline?.value != null ? yAt(baseline.value) : null

    return (
        <div>
            {/* 위 눈금 글자와 말풍선은 플롯 위 띠 안에만 */}
            <div className="relative h-7">
                <span aria-hidden="true" className={`absolute left-0 top-0 text-sm tabular-nums text-mb-text-2 transition-opacity ${shown == null ? '' : 'opacity-0'}`}>
                    {formatValue(high)}{noun}
                </span>
                <ChartTooltip index={shown} center={shown == null ? 0 : xAt(shown)} width={width} className="top-0" title={tipText} />
                <ChartLive text={focused && tipText} />
            </div>
            <div>
                <div ref={setPlot} role="img" aria-label={summary} {...targetProps} className="relative cursor-default rounded-sm" style={{ height }}>
                    {/* 아래 눈금은 플롯 안 왼쪽 아래. 축 글자 줄은 날짜가 왼쪽 끝을 씀 */}
                    <span aria-hidden="true" className="pointer-events-none absolute bottom-1.5 left-0 text-sm leading-none tabular-nums text-mb-text-2">
                        {formatValue(low)}{noun}
                    </span>
                    {width > 0 && (
                        <svg width={width} height={height} aria-hidden="true" className="block overflow-visible">
                            <line x1="0" x2={width} y1="0.5" y2="0.5" stroke="var(--mb-viz-grid)" />
                            <line x1="0" x2={width} y1={height - 0.5} y2={height - 0.5} stroke="var(--mb-viz-grid)" />
                            {baselineY != null && (
                                <line x1="0" x2={width} y1={baselineY} y2={baselineY} stroke="var(--mb-text-2)" strokeWidth="1.5" strokeDasharray="4 3" />
                            )}
                            {shown != null && (
                                <line x1={xAt(shown)} x2={xAt(shown)} y1="0" y2={height} stroke="var(--mb-viz-zero)" />
                            )}
                            {segments.filter((segment) => segment.length > 1).map((segment) => (
                                <path
                                    key={segment[0]}
                                    d={segment.map((index, order) => `${order ? 'L' : 'M'}${xAt(index)},${yAt(points[index].value)}`).join('')}
                                    fill="none"
                                    stroke="var(--mb-accent)"
                                    strokeWidth="2"
                                    strokeLinejoin="round"
                                    strokeLinecap="round"
                                />
                            ))}
                            {points.map((point, index) => {
                                if (point.value == null) return null
                                const alone = segments.some((segment) => segment.length === 1 && segment[0] === index)
                                if (!alone && index !== shown && slot < DOT_FROM) return null
                                return (
                                    <circle
                                        key={point.date}
                                        cx={xAt(index)}
                                        cy={yAt(point.value)}
                                        r={index === shown ? 5 : 4}
                                        fill="var(--mb-accent)"
                                        stroke="var(--mb-fill)"
                                        strokeWidth="2"
                                    />
                                )
                            })}
                        </svg>
                    )}
                </div>
                <TimeAxis dates={points.map((point) => point.date)} unit={unit} />
            </div>
            {/* 기준선 이름은 선과 겹치지 않게 축 아래 범례로 */}
            {baselineY != null && (
                <p aria-hidden="true" className="mt-2 inline-flex items-center gap-2 text-sm tabular-nums text-mb-text-2">
                    <svg width="16" height="2" className="overflow-visible">
                        <line x1="0" x2="16" y1="1" y2="1" stroke="var(--mb-text-2)" strokeWidth="1.5" strokeDasharray="4 3" />
                    </svg>
                    {baseline.label} {formatValue(baseline.value)}{noun}
                </p>
            )}
            <ChartTable
                caption={`${title} ${unit === 'WEEK' ? '주별' : '날짜별'} 값`}
                columns={[unit === 'WEEK' ? '주' : '날짜', '값', '표본']}
                rows={points.map((point) => ({
                    key: point.date,
                    cells: [
                        bucketLabel(point.date, unit),
                        point.value == null ? '없음' : `${formatValue(point.value)}${noun}`,
                        `${formatCount(point.count)}${countNoun}`,
                    ],
                }))}
            />
        </div>
    )
}
