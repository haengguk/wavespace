import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'

const MINUS = '−'

// 증감은 색 말고 부호 글자로도 구분(색만으로 읽지 않게). 0은 부호 없이
const signed = (value, noun) => {
    if (value === 0) return `0${noun}`
    return `${value > 0 ? '+' : MINUS}${formatCount(Math.abs(value))}${noun}`
}

// 기준 시점(기간 초·지금)은 청회색, 늘어난 몫은 초록, 줄어든 몫은 빨강. 방향은 부호 글자와 막대가 자라는 쪽으로도 읽힘
const FILL = {
    total: 'var(--mb-viz-base)',
    up: 'var(--mb-viz-ok)',
    down: 'var(--mb-viz-down)',
    settled: 'var(--mb-accent)',
}

// steps: [{ key, label, value, kind: 'total' | 'delta' }]. total은 0부터 그 값까지, delta는 앞 누적에서 이어서 부호만큼.
// 줄마다 이름 · 막대 · 값을 늘 글자로 적으므로 말풍선은 두지 않음. 0부터 시작하는 한 축이라 작은 증감은 짧게 보이는 게 맞음
// lossDown: 줄어든 몫이 손실(탈퇴·삭제)이면 빨강. 줄어드는 게 일을 마친 흐름(신고 대기열의 숨김·기각)은 false로 파랑
export default function Waterfall({ title, steps, noun = '', lossDown = true, className = '' }) {
    const rows = steps.reduce((list, step) => {
        if (step.kind === 'total') {
            return [...list, { ...step, from: 0, to: step.value, fill: FILL.total, text: `${formatCount(step.value)}${noun}` }]
        }
        const from = list.length ? list[list.length - 1].to : 0
        return [...list, { ...step, from, to: from + step.value, fill: step.value < 0 ? (lossDown ? FILL.down : FILL.settled) : FILL.up, text: signed(step.value, noun) }]
    }, [])
    const max = rows.reduce((best, row) => Math.max(best, row.from, row.to), 0)
    const summary = `${title}: ${rows.map((row) => `${row.label} ${row.text}`).join(', ')}`

    return (
        <div className={className}>
            <div role="img" aria-label={summary} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 text-sm">
                {rows.map((row) => {
                    // 집계가 어긋나 음수가 와도 막대는 칸 안에. 값 글자는 받은 그대로
                    const low = Math.max(Math.min(row.from, row.to), 0)
                    const span = Math.max(Math.max(row.from, row.to), 0) - low
                    const left = max > 0 ? (low / max) * 100 : 0
                    const size = max > 0 ? (span / max) * 100 : 0
                    // 값 쪽 끝만 둥글게. 줄어든 몫은 왼쪽으로 자라므로 왼쪽 끝이 값 쪽
                    const radius = row.kind === 'delta' && row.value < 0 ? 'rounded-l' : 'rounded-r'
                    return (
                        <div key={row.key} aria-hidden="true" className="contents">
                            <span className="text-mb-text">{row.label}</span>
                            <span className="relative h-6">
                                {span === 0
                                    ? <span className="absolute inset-y-0 w-0.5 bg-[var(--mb-viz-zero)]" style={{ left: `${left}%` }} />
                                    : <span className={`absolute inset-y-0 ${radius}`} style={{ left: `${left}%`, width: `max(${size}%, 2px)`, background: row.fill }} />}
                            </span>
                            <span className={`text-right tabular-nums ${row.kind === 'total' ? 'text-mb-text' : 'font-semibold text-mb-text'}`}>{row.text}</span>
                        </div>
                    )
                })}
            </div>
            <ChartTable
                caption={`${title} 단계별 값`}
                columns={['단계', '변화', '누적']}
                rows={rows.map((row) => ({
                    key: row.key,
                    cells: [row.label, row.kind === 'total' ? '—' : row.text, `${formatCount(row.to)}${noun}`],
                }))}
            />
        </div>
    )
}
