import { useEffect, useState } from 'react'
import { formatCount, intensityColor } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import ChartTooltip from './ChartTooltip'
import useElementWidth from './useElementWidth'

const ROW = 24
const GAP = 2
const TIP = 24
const TIP_GAP = 4
// 재방문 표와 같은 농도 단계(adminStats INTENSITY_STEPS) 중 0건은 10%, 나머지는 최댓값의 세 구간에 25·45·70%
const STEPS = [1, 2, 3, 4]
const levelOf = (value, max) => (value <= 0 || max <= 0 ? 0 : Math.min(3, Math.ceil((value / max) * 3)))

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

// 합계와 가장 많은 칸(같으면 앞선 칸)
function scan(cells) {
    return cells.reduce((found, values, row) => values.reduce((acc, value, column) => ({
        total: acc.total + value,
        max: value > acc.max ? value : acc.max,
        peak: value > acc.max ? { row, column } : acc.peak,
    }), found), { total: 0, max: 0, peak: { row: 0, column: 0 } })
}

function legendOf(max, noun) {
    const items = [{ level: 0, text: `0${noun}` }]
    for (let level = 1; level <= 3; level += 1) {
        const low = Math.floor((max * (level - 1)) / 3) + 1
        const high = Math.floor((max * level) / 3)
        if (low > high) continue
        items.push({ level, text: low === high ? `${formatCount(low)}${noun}` : `${formatCount(low)}~${formatCount(high)}${noun}` })
    }
    return items
}

// cells: [행][열] 개수. 칸에 숫자를 적기엔 작아 값은 말풍선과 표로, 색은 보조.
// 격자 전체가 탭 한 칸이고 처음엔 가장 많은 칸에 초점, 화살표로 칸을 옮기고 Esc로 닫음. 마우스는 올린 칸, 터치는 누른 칸.
// 좁은 화면에서는 격자만 칸 안에서 가로로 넘기고 행 이름 열은 고정
export default function Heatmap({
    title,
    cells,
    rowLabels,
    columnLabels,
    columnMarks = [],
    noun = '',
    rowHeading = '',
    cellLabel = (row, column) => `${rowLabels[row]} ${columnLabels[column]}`,
    className = '',
}) {
    const [area, setArea] = useState(null)
    const [frame, setFrame] = useState(null)
    const width = useElementWidth(area)
    const [active, setActive] = useState(null)
    const rows = cells.length
    const columns = cells[0]?.length ?? 0

    const { total, max, peak } = scan(cells)

    useEffect(() => {
        if (active == null) return undefined
        const onOutside = (event) => {
            if (!frame?.contains(event.target)) setActive(null)
        }
        document.addEventListener('pointerdown', onOutside)
        return () => document.removeEventListener('pointerdown', onOutside)
    }, [active, frame])

    const valueText = (value) => `${formatCount(value)}${noun}`
    const rowTotals = cells.map((values) => values.reduce((sum, value) => sum + value, 0))
    const busiestRow = rowTotals.indexOf(Math.max(...rowTotals))
    const summary = total === 0
        ? `${title}: 기록 없음`
        : `${title}: 합계 ${valueText(total)}, 가장 많은 칸 ${cellLabel(peak.row, peak.column)} ${valueText(max)}, 가장 많은 줄 ${rowLabels[busiestRow]} ${valueText(rowTotals[busiestRow])}`

    const cellAt = (event) => {
        const target = event.target.closest?.('[data-cell]')
        if (!target) return null
        return { row: Number(target.dataset.row), column: Number(target.dataset.column) }
    }
    const onKeyDown = (event) => {
        if (event.key === 'Escape') {
            setActive(null)
            return
        }
        const current = active ?? peak
        const next = {
            ArrowLeft: { ...current, column: current.column - 1 },
            ArrowRight: { ...current, column: current.column + 1 },
            ArrowUp: { ...current, row: current.row - 1 },
            ArrowDown: { ...current, row: current.row + 1 },
            Home: { ...current, column: 0 },
            End: { ...current, column: columns - 1 },
        }[event.key]
        if (!next) return
        event.preventDefault()
        setActive({ row: clamp(next.row, 0, rows - 1), column: clamp(next.column, 0, columns - 1) })
    }

    const slot = columns ? width / columns : 0
    const index = active == null ? null : active.row * columns + active.column
    // 위 두 줄은 칸 아래, 나머지는 칸 위에 말풍선. 넘김 칸 밖으로 잘리지 않음
    const tipTop = active == null ? 0 : active.row < 2
        ? (active.row + 1) * (ROW + GAP) + TIP_GAP
        : active.row * (ROW + GAP) - TIP - TIP_GAP
    const legend = legendOf(max, noun)

    return (
        <div className={className}>
            <div className="overflow-x-auto [contain:paint]">
                <div ref={setFrame} className="flex min-w-[30rem] gap-2">
                    <div aria-hidden="true" className="sticky left-0 z-[1] shrink-0 bg-[var(--mb-fill)] text-sm text-mb-text-2">
                        {rowLabels.map((label) => (
                            <div key={label} className="flex items-center pr-1" style={{ height: ROW, marginBottom: GAP }}>{label}</div>
                        ))}
                    </div>
                    <div className="relative min-w-0 flex-1">
                        <div
                            ref={setArea}
                            role="img"
                            aria-label={summary}
                            tabIndex={0}
                            onFocus={() => setActive((current) => current ?? peak)}
                            onBlur={() => setActive(null)}
                            onKeyDown={onKeyDown}
                            onPointerMove={(event) => { if (event.pointerType === 'mouse') setActive(cellAt(event)) }}
                            onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
                            onPointerDown={(event) => { if (event.pointerType !== 'mouse') setActive(cellAt(event)) }}
                            className="grid cursor-default rounded-sm"
                            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: GAP }}
                        >
                            {cells.map((values, row) => values.map((value, column) => {
                                const on = active?.row === row && active?.column === column
                                return (
                                    <span
                                        key={`${row}-${column}`}
                                        data-cell=""
                                        data-row={row}
                                        data-column={column}
                                        className={`rounded-sm ${on ? 'outline outline-2 outline-offset-1 outline-mb-text' : ''}`}
                                        style={{ height: ROW, background: intensityColor(STEPS[levelOf(value, max)]) }}
                                    />
                                )
                            }))}
                        </div>
                        <div aria-hidden="true" className="relative mt-1 h-5 text-sm text-mb-text-2">
                            {columnMarks.map((column) => (
                                <span
                                    key={column}
                                    className="absolute top-0 whitespace-nowrap"
                                    style={column === columns - 1 && column > 0 ? { right: 0 } : { left: `${(column / columns) * 100}%` }}
                                >
                                    {columnLabels[column]}
                                </span>
                            ))}
                        </div>
                        <div className="pointer-events-none absolute inset-x-0 top-0">
                            <ChartTooltip
                                index={index}
                                center={active == null ? 0 : (active.column + 0.5) * slot}
                                width={width}
                                style={{ top: tipTop }}
                                title={active && `${cellLabel(active.row, active.column)} · ${valueText(cells[active.row][active.column])}`}
                            />
                        </div>
                    </div>
                </div>
            </div>
            <div aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mb-text-2">
                {legend.map((item) => (
                    <span key={item.level} className="inline-flex items-center gap-1.5">
                        <span className="h-3.5 w-3.5 rounded-sm" style={{ background: intensityColor(STEPS[item.level]) }} />
                        {item.text}
                    </span>
                ))}
            </div>
            <ChartTable
                caption={`${title} 칸별 값`}
                columns={[rowHeading, ...columnLabels]}
                rows={cells.map((values, row) => ({ key: rowLabels[row], cells: [rowLabels[row], ...values.map(formatCount)] }))}
            />
        </div>
    )
}
