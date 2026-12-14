import { useState } from 'react'
import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import { PERCENT_FROM, shareText } from './chartFormat'

const SIZE = 132
const STROKE = 18
const RADIUS = (SIZE - STROKE) / 2
const CENTER = SIZE / 2
// 조각 사이 2px 바탕색 틈, 아주 작은 조각도 3px는 보이게(링 가운데 둘레 기준)
const GAP_ANGLE = 2 / RADIUS
const MIN_ANGLE = 3 / RADIUS
const LIMIT = 4

const pointAt = (angle) => [CENTER + RADIUS * Math.sin(angle), CENTER - RADIUS * Math.cos(angle)]

function arcPath(start, end) {
    const [x0, y0] = pointAt(start)
    const [x1, y1] = pointAt(end)
    const large = end - start > Math.PI ? 1 : 0
    return `M${x0},${y0}A${RADIUS},${RADIUS} 0 ${large} 1 ${x1},${y1}`
}

// parts: [{ key, label, value, tone }]. 한 전체를 4조각 이하로 나누고 가운데 합계가 주제일 때만(가입 경로, 사진 출처).
// 각도는 막대 길이보다 비교가 부정확하므로 범례에 값과 비율을 늘 글자로 적음. 그래서 말풍선 없이 마우스를 올린 조각과 범례 줄만 함께 강조
export default function Donut({ title, parts, noun = '', centerLabel, emptyText, className = '' }) {
    const [hovered, setHovered] = useState(null)
    if (parts.length > LIMIT) throw new RangeError(`도넛은 ${LIMIT}조각까지입니다. 더 많으면 순위 막대로 그려야 합니다`)

    const total = parts.reduce((sum, part) => sum + part.value, 0)
    if (total === 0) {
        return <p className={`py-6 text-center text-sm text-mb-text-2 ${className}`}>{emptyText}</p>
    }

    const valueText = (value) => `${formatCount(value)}${noun}`
    const showShare = total >= PERCENT_FROM
    const drawn = parts.filter((part) => part.value > 0)
    const gap = drawn.length > 1 ? GAP_ANGLE : 0
    const arcs = drawn.reduce((list, part) => {
        const from = list.length ? list[list.length - 1].to : 0
        const to = from + (part.value / total) * Math.PI * 2
        const start = from + gap / 2
        return [...list, { ...part, from, to, start, end: Math.max(to - gap / 2, start + MIN_ANGLE) }]
    }, [])
    const summary = `${title}: 합계 ${valueText(total)}, ${parts.map((part) => `${part.label} ${valueText(part.value)} ${shareText(part.value, total)}`).join(', ')}`
    const dim = (key) => (hovered == null || hovered === key ? 1 : 0.35)
    const hover = (key) => ({
        onPointerEnter: (event) => { if (event.pointerType === 'mouse') setHovered(key) },
        onPointerLeave: (event) => { if (event.pointerType === 'mouse') setHovered(null) },
    })

    return (
        <div className={className}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
                    <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={summary} className="block">
                        {arcs.length === 1
                            ? <circle cx={CENTER} cy={CENTER} r={RADIUS} fill="none" stroke={arcs[0].tone.fill} strokeWidth={STROKE} />
                            : arcs.map((arc) => (
                                <path
                                    key={arc.key}
                                    d={arcPath(arc.start, arc.end)}
                                    fill="none"
                                    stroke={arc.tone.fill}
                                    strokeWidth={STROKE}
                                    opacity={dim(arc.key)}
                                    className="transition-opacity"
                                    {...hover(arc.key)}
                                />
                            ))}
                    </svg>
                    <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-stat font-bold leading-tight text-mb-text proportional-nums">{formatCount(total)}</span>
                        <span className="text-sm text-mb-text-2">{centerLabel ?? noun}</span>
                    </div>
                </div>
                <ul aria-hidden="true" className={`grid min-w-40 flex-1 items-center gap-x-3 gap-y-2 text-sm ${showShare ? 'grid-cols-[minmax(0,1fr)_auto_auto]' : 'grid-cols-[minmax(0,1fr)_auto]'}`}>
                    {parts.map((part) => (
                        <li key={part.key} {...hover(part.key)} className="contents">
                            <span className="inline-flex min-w-0 items-center gap-1.5 text-mb-text transition-opacity" style={{ opacity: dim(part.key) }}>
                                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: part.tone.fill }} />
                                <span className="truncate">{part.label}</span>
                            </span>
                            <span className="text-right tabular-nums text-mb-text transition-opacity" style={{ opacity: dim(part.key) }}>{valueText(part.value)}</span>
                            {showShare && (
                                <span className="text-right tabular-nums text-mb-text-2 transition-opacity" style={{ opacity: dim(part.key) }}>{shareText(part.value, total)}</span>
                            )}
                        </li>
                    ))}
                </ul>
            </div>
            <ChartTable
                caption={`${title} 구성`}
                columns={['항목', '값', '비율']}
                rows={parts.map((part) => ({ key: part.key, cells: [part.label, valueText(part.value), shareText(part.value, total)] }))}
            />
        </div>
    )
}
