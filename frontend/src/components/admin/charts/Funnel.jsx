import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import { biggestDrop, shareText } from './chartFormat'

// steps: [{ key, label, value, of?, note? }]. 첫 단계가 전체. of는 전환율 분모로, 없으면 바로 앞 단계 값.
// 막대는 첫 단계 대비 길이(한 기준선에서 왼쪽 정렬), 트랙은 첫 단계 전체. 단계는 이름과 위치가 순서를 말하므로 색은 하나이고, 가장 많이 빠진 단계만 경고색.
// 인원과 직전 대비를 늘 글자로 적어 말풍선 없음. 그 단계의 전환율은 굵은 글자도 함께
// countLabel은 단계별 수 열의 이름(회원이면 인원, 묶음이면 묶음)
export default function Funnel({ title, steps, noun = '', countLabel = '인원', emptyText, className = '' }) {
    const first = steps[0]?.value ?? 0
    if (first === 0) {
        return <p className={`py-6 text-center text-sm text-mb-text-2 ${className}`}>{emptyText}</p>
    }

    const drop = biggestDrop(steps)
    const rows = steps.map((step, index) => {
        const of = index === 0 ? null : (step.of ?? steps[index - 1].value)
        return {
            ...step,
            of,
            conversion: of == null ? null : of === 0 ? '—' : shareText(step.value, of),
            fromFirst: shareText(step.value, first),
        }
    })
    const valueText = (value) => `${formatCount(value)}${noun}`
    const summary = `${title}: ${rows.map((row) => (row.conversion == null
        ? `${row.label} ${valueText(row.value)}`
        : `${row.label} ${valueText(row.value)}(직전 대비 ${row.conversion})`)).join(', ')}`

    return (
        <div className={className}>
            <div role="img" aria-label={summary} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-3 text-sm">
                <span aria-hidden="true" className="contents text-mb-text-2">
                    <span className="col-span-2" />
                    <span className="text-right">{countLabel}</span>
                    <span className="text-right">직전 대비</span>
                </span>
                {rows.map((row) => {
                    const ratio = row.value / first
                    const worst = drop?.key === row.key
                    return (
                        <div key={row.key} aria-hidden="true" className="contents">
                            <span className="whitespace-nowrap text-mb-text">{row.label}</span>
                            <span className="relative h-4 overflow-hidden rounded bg-[var(--mb-viz-track)]">
                                {row.value > 0 && (
                                    <span className="absolute inset-y-0 left-0 rounded-r" style={{ width: `max(${ratio * 100}%, 2px)`, background: worst ? 'var(--mb-viz-warn)' : 'var(--mb-accent)' }} />
                                )}
                            </span>
                            <span className="text-right tabular-nums text-mb-text">{valueText(row.value)}</span>
                            <span className={`min-w-[4.5rem] text-right tabular-nums ${worst ? 'font-semibold text-[color:var(--mb-adm-warn-text)]' : 'text-mb-text-2'}`}>
                                {row.conversion ?? ''}
                            </span>
                            {row.note && <span className="col-start-2 col-end-5 -mt-1.5 text-mb-text-2">{row.note}</span>}
                        </div>
                    )
                })}
            </div>
            <ChartTable
                caption={`${title} 단계별 ${countLabel}`}
                columns={['단계', countLabel, '직전 대비', `${steps[0].label} 대비`]}
                rows={rows.map((row) => ({
                    key: row.key,
                    cells: [row.note ? `${row.label} (${row.note})` : row.label, valueText(row.value), row.conversion ?? '—', row.fromFirst],
                }))}
            />
        </div>
    )
}
