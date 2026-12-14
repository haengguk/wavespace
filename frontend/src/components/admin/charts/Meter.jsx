import { OctagonAlert, TriangleAlert } from 'lucide-react'
import { percentText } from './chartFormat'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 이름 | 막대 | 값 목록(MeterList·BarList)의 열. 이름 열은 가장 긴 이름만큼(휴대폰 7.5rem, 그 위 10rem까지, 넘으면 말줄임).
// 줄마다 따로 재면 막대 시작이 어긋나므로 목록 하나의 격자를 줄들이 subgrid로 나눠 씀
export const LIST_COLUMNS = 'grid grid-cols-[fit-content(7.5rem)_minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[fit-content(10rem)_minmax(0,1fr)_auto]'

// 채움은 상태를 따름(보통 검정 → 경고 → 위험). 트랙은 같은 회색 계열 한 단계 진한 칸(--mb-viz-track)
const STATUS = {
    ok: { fill: 'var(--mb-accent)', Icon: null },
    warn: { fill: 'var(--mb-viz-warn)', Icon: TriangleAlert },
    danger: { fill: 'var(--mb-danger)', Icon: OctagonAlert },
}

// 상태는 색만으로 두지 않고 아이콘과 글자를 함께
function StatusNote({ status, statusText }) {
    const { Icon, fill } = STATUS[status] ?? STATUS.ok
    if (!statusText) return null
    return (
        <span className={`inline-flex items-center gap-1 ${status === 'danger' ? 'text-mb-danger' : 'text-mb-text'}`}>
            {Icon && <Icon className="h-4 w-4 shrink-0" style={{ color: fill }} aria-hidden="true" />}
            {statusText}
        </span>
    )
}

// 기준선(목표·한도)은 1.5px 점선, 트랙 위아래로 조금 나오게
function TargetMark({ position }) {
    return (
        <svg
            aria-hidden="true"
            width="2"
            height="16"
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
            style={{ left: `${position * 100}%` }}
        >
            <line x1="1" x2="1" y1="0" y2="16" stroke="var(--mb-text-2)" strokeWidth="1.5" strokeDasharray="3 2" />
        </svg>
    )
}

function Track({ ratio, status, target }) {
    return (
        <span className="relative block h-2">
            <span className="absolute inset-0 overflow-hidden rounded-full bg-[var(--mb-viz-track)]">
                {ratio > 0 && (
                    <span
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{ width: `${Math.max(ratio * 100, 2)}%`, background: (STATUS[status] ?? STATUS.ok).fill }}
                    />
                )}
            </span>
            {target && <TargetMark position={target} />}
        </span>
    )
}

const meterProps = ({ label, value, max, valueText }) => ({
    role: 'meter',
    'aria-label': label,
    'aria-valuemin': 0,
    'aria-valuemax': max,
    // meter는 범위 밖 값을 못 가지므로 넘친 값은 끝에 두고 글자로 실제 값을 알림
    'aria-valuenow': clamp(value, 0, max),
    'aria-valuetext': valueText,
})

// 0 이하 한도는 막대를 비움(0으로 나눠 NaN%가 되지 않게)
const ratioOf = (value, max) => (max > 0 ? clamp(value / max, 0, 1) : 0)

// 한도·목표가 있는 비율 하나. 위 줄에 이름과 값(+ 상태), 아래 막대와 기준선 이름.
// target: { value, label } (value는 value·max와 같은 단위)
export default function Meter({ label, value, max = 1, valueText, status = 'ok', statusText, target, className = '' }) {
    const shown = valueText ?? (max > 0 ? percentText(value, max) : '—')
    const targetRatio = target ? ratioOf(target.value, max) : null
    return (
        <div className={className}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
                <span className="text-mb-text">{label}</span>
                <span className="inline-flex items-baseline gap-2 tabular-nums">
                    <StatusNote status={status} statusText={statusText} />
                    <span className="font-semibold text-mb-text">{shown}</span>
                </span>
            </div>
            <div {...meterProps({ label, value, max, valueText: statusText ? `${shown}, ${statusText}` : shown })} className="mt-2">
                <Track ratio={ratioOf(value, max)} status={status} target={targetRatio} />
            </div>
            {target && (
                <div aria-hidden="true" className="relative mt-1 h-5 text-sm text-mb-text-2">
                    {/* 기준선 이름은 눈금 바로 밑. 양 끝 가까이에서는 막대 밖으로 나가지 않게 눈금 안쪽으로 붙임 */}
                    <span
                        className="absolute top-0 whitespace-nowrap"
                        style={targetRatio > 0.85
                            ? { right: `${(1 - targetRatio) * 100}%` }
                            : { left: `${targetRatio * 100}%`, transform: targetRatio < 0.15 ? 'none' : 'translateX(-50%)' }}
                    >
                        {target.label} {target.text ?? percentText(target.value, max)}
                    </span>
                </div>
            )}
        </div>
    )
}

// 같은 성격의 비율 여러 개(메타 보유율·알림 읽음률 등). 줄마다 이름 | 막대 | 값, 상태 글자는 값 아래.
// items: [{ key, label, value, max?, valueText?, status?, statusText? }]. target은 목록 전체에 같은 기준선 하나.
// end: 막대 끝이 뜻하는 값(경과 시간처럼 길수록 나쁜 막대에서 꽉 찬 막대가 몇인지)
export function MeterList({ items, target, end, className = '' }) {
    const targetRatio = target ? ratioOf(target.value, target.max ?? 1) : null
    return (
        <div className={className}>
            <ul className={`${LIST_COLUMNS} gap-y-3`}>
                {items.map((item) => {
                    const max = item.max ?? 1
                    const status = item.status ?? 'ok'
                    const shown = item.valueText ?? (max > 0 ? percentText(item.value, max) : '—')
                    return (
                        <li key={item.key} className="col-span-3 grid grid-cols-subgrid items-center text-sm">
                            <span className="truncate text-mb-text" title={item.label}>{item.label}</span>
                            <div {...meterProps({ label: item.label, value: item.value, max, valueText: item.statusText ? `${shown}, ${item.statusText}` : shown })}>
                                <Track ratio={ratioOf(item.value, max)} status={status} target={targetRatio} />
                            </div>
                            <span className="min-w-[3.5rem] text-right font-semibold tabular-nums text-mb-text">{shown}</span>
                            {item.statusText && (
                                <span className="col-start-2 col-end-4 mt-1">
                                    <StatusNote status={status} statusText={item.statusText} />
                                </span>
                            )}
                        </li>
                    )
                })}
            </ul>
            {(target || end) && (
                <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mb-text-2">
                    {target && (
                        <span className="inline-flex items-center gap-2">
                            <svg aria-hidden="true" width="16" height="2" className="overflow-visible">
                                <line x1="0" x2="16" y1="1" y2="1" stroke="var(--mb-text-2)" strokeWidth="1.5" strokeDasharray="3 2" />
                            </svg>
                            {target.label} {target.text ?? percentText(target.value, target.max ?? 1)}
                        </span>
                    )}
                    {end && <span>막대 끝 {end}</span>}
                </p>
            )}
        </div>
    )
}
