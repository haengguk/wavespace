import { OctagonAlert, TriangleAlert } from 'lucide-react'
import { formatCount } from '../../../utils/adminStats'
import { limitStatus, percentText } from './chartFormat'

const WIDTH = 240
const CX = 120
const CY = 116
const R = 100
const STROKE = 14
const WARN_AT = 0.8

const FILL = { ok: 'var(--mb-accent)', warn: 'var(--mb-viz-warn)', danger: 'var(--mb-viz-danger)' }
const ICON = { warn: TriangleAlert, danger: OctagonAlert }

const clamp = (value) => Math.min(Math.max(value, 0), 1)

// t: 0 = 왼쪽 끝, 1 = 오른쪽 끝. 위로 넘어가는 반원
const pointAt = (t, radius = R) => {
    const angle = Math.PI * (1 - t)
    return [CX + radius * Math.cos(angle), CY - radius * Math.sin(angle)]
}

const arc = (from, to) => {
    const [x0, y0] = pointAt(from)
    const [x1, y1] = pointAt(to)
    return `M${x0},${y0} A${R},${R} 0 0 1 ${x1},${y1}`
}

// 한도가 있는 값 하나(오늘 외부 API 사용량). 한 화면에 하나만. 80%에 눈금, 넘으면 경고, 한도에 닿으면 위험.
// 상태는 색만으로 두지 않고 아이콘 + 글자(warnText·dangerText)
export default function Gauge({ label, value, max, unit = '', warnText = '한도에 가까움', dangerText = '한도 도달', className = '' }) {
    const ratio = max > 0 ? clamp(value / max) : 0
    const status = limitStatus(value, max, { warnAt: WARN_AT })
    const Icon = ICON[status]
    const statusText = { warn: warnText, danger: dangerText }[status] ?? null
    const share = max > 0 ? percentText(Math.min(value, max), max) : null
    const [tickInX, tickInY] = pointAt(WARN_AT, R - STROKE / 2 - 3)
    const [tickOutX, tickOutY] = pointAt(WARN_AT, R + STROKE / 2 + 3)
    const [labelX, labelY] = pointAt(WARN_AT, R + STROKE / 2 + 16)
    const valueText = `${formatCount(value)}${unit}, 한도 ${formatCount(max)}${unit}의 ${share ?? '0%'}${statusText ? `, ${statusText}` : ''}`

    return (
        <div className={className}>
            <p className="text-sm text-mb-text">{label}</p>
            <div
                role="meter"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={Math.min(Math.max(value, 0), max)}
                aria-valuetext={valueText}
                className="relative mx-auto mt-2 w-full max-w-[15rem]"
            >
                <svg viewBox={`0 0 ${WIDTH} ${CY + 4}`} aria-hidden="true" className="block w-full overflow-visible">
                    <path d={arc(0, 1)} fill="none" stroke="var(--mb-viz-track)" strokeWidth={STROKE} />
                    {ratio > 0 && (
                        <path d={arc(0, Math.max(ratio, 0.01))} fill="none" stroke={FILL[status]} strokeWidth={STROKE} />
                    )}
                    <line
                        x1={tickInX}
                        y1={tickInY}
                        x2={tickOutX}
                        y2={tickOutY}
                        stroke="var(--mb-text-2)"
                        strokeWidth="1.5"
                        strokeDasharray="3 2"
                    />
                    <text x={labelX} y={labelY} textAnchor="middle" dominantBaseline="middle" className="text-sm tabular-nums" style={{ fill: 'var(--mb-text-2)' }}>
                        {percentText(WARN_AT, 1)}
                    </text>
                </svg>
                <div aria-hidden="true" className="absolute inset-x-0 bottom-0 flex flex-col items-center">
                    <span className="text-stat font-bold leading-tight tabular-nums text-mb-text">{formatCount(value)}</span>
                    <span className="text-sm tabular-nums text-mb-text-2">{share ? `한도의 ${share}` : '한도 없음'}</span>
                </div>
            </div>
            <div aria-hidden="true" className="mx-auto mt-1 flex w-full max-w-[15rem] justify-between px-1 text-sm tabular-nums text-mb-text-2">
                <span>0</span>
                <span>{formatCount(max)}{unit}</span>
            </div>
            {Icon && (
                <p className={`mt-2 inline-flex items-center gap-1 text-sm ${status === 'danger' ? 'text-mb-danger' : 'text-mb-text'}`}>
                    <Icon className="h-4 w-4 shrink-0" style={{ color: FILL[status] }} aria-hidden="true" />
                    {statusText}
                </p>
            )}
        </div>
    )
}
