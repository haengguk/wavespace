import { useLayoutEffect, useRef, useState } from 'react'
import { formatCount } from '../../../utils/adminStats'
import { ChartTable } from './ChartCard'
import { shareText } from './chartFormat'
import ChartLive from './ChartLive'
import ChartTooltip from './ChartTooltip'
import useChartCursor from './useChartCursor'
import useElementWidth from './useElementWidth'
import { categoryTone } from './vizColors'

const LABEL_PADDING = 12

// parts: [{ key, label, value, tone? }]. tone은 vizColors의 categoryTone이나 상태 색(OK_TONE 등). 없으면 놓인 순서대로 범주 색.
// 한 전체를 나눈 막대라 기준선이 없음. thin: 8px, 글자 없음, 양 끝만 둥글게. tall: 28px, 조각마다 4px 모서리와 안쪽 비율 글자.
// 조각 사이는 2px 바탕색 틈, 0인 조각은 그리지 않음(표에는 남김). 글자가 안 들어가는 조각은 글자를 빼고 말풍선·표로
export default function SegmentBar({ title, parts, size = 'thin', noun = '', emptyText, legend = true, className = '' }) {
    const [bar, setBar] = useState(null)
    const width = useElementWidth(bar)
    const labelRefs = useRef([])
    const blockRefs = useRef([])
    const [fits, setFits] = useState([])

    const total = parts.reduce((sum, part) => sum + part.value, 0)
    const drawn = parts
        .map((part, index) => ({ ...part, tone: part.tone ?? categoryTone(index) }))
        .filter((part) => part.value > 0)
    const tall = size === 'tall'

    // 구간 경계 비율. 말풍선 칸 찾기용
    const edges = []
    drawn.reduce((sum, part) => {
        const next = sum + part.value
        edges.push(next / total)
        return next
    }, 0)
    const indexAt = (ratio) => {
        const found = edges.findIndex((edge) => ratio < edge)
        return found < 0 ? drawn.length - 1 : found
    }
    const { active, targetProps, focused } = useChartCursor({ count: drawn.length, container: bar?.parentElement, indexAt })

    // 조각 값이 바뀌거나 폭이 바뀔 때만 다시 잼
    const signature = drawn.map((part) => `${part.key}:${part.value}`).join('|')
    const drawnCount = drawn.length
    useLayoutEffect(() => {
        if (!tall) return
        const next = Array.from({ length: drawnCount }, (_, index) => {
            const label = labelRefs.current[index]
            const block = blockRefs.current[index]
            return Boolean(label && block && label.scrollWidth + LABEL_PADDING <= block.clientWidth)
        })
        setFits((current) => (current.length === next.length && current.every((fit, index) => fit === next[index]) ? current : next))
    }, [tall, width, signature, drawnCount])

    if (total === 0) {
        return <p className={`py-4 text-center text-sm text-mb-text-2 ${className}`}>{emptyText}</p>
    }

    const valueText = (part) => `${formatCount(part.value)}${noun}`
    const summary = `${title}: ${drawn.map((part) => `${part.label} ${valueText(part)} ${shareText(part.value, total)}`).join(', ')}`
    const tipPart = active == null ? null : drawn[active]
    const tipText = tipPart && `${tipPart.label} · ${valueText(tipPart)} · ${shareText(tipPart.value, total)}`
    const tipCenter = active == null ? 0 : ((active === 0 ? 0 : edges[active - 1]) + edges[active]) / 2 * width

    return (
        <div className={className}>
            <div className="relative">
                {/* 말풍선은 막대 아래, 같은 값을 적은 범례 자리에. 위에 놓인 제목을 가리지 않음 */}
                <ChartTooltip
                    index={active}
                    center={tipCenter}
                    width={width}
                    className="top-full mt-1.5"
                    title={tipText}
                />
                <ChartLive text={focused && tipText} />
                <div
                    ref={setBar}
                    role="img"
                    aria-label={summary}
                    {...targetProps}
                    className={`flex cursor-default gap-0.5 ${tall ? 'h-7' : 'h-2 overflow-hidden rounded-full'}`}
                >
                    {drawn.map((part, index) => (
                        <span
                            key={part.key}
                            ref={(node) => { blockRefs.current[index] = node }}
                            className={`relative flex min-w-0.5 items-center overflow-hidden transition-opacity ${tall ? 'rounded' : ''}`}
                            style={{
                                flex: `${part.value} 1 0`,
                                background: part.tone.fill,
                                opacity: active == null || active === index ? 1 : 0.35,
                            }}
                        >
                            {tall && (
                                <span
                                    ref={(node) => { labelRefs.current[index] = node }}
                                    aria-hidden="true"
                                    className="whitespace-nowrap pl-1.5 text-sm font-semibold tabular-nums"
                                    style={{ color: part.tone.ink, visibility: fits[index] ? 'visible' : 'hidden' }}
                                >
                                    {shareText(part.value, total)}
                                </span>
                            )}
                        </span>
                    ))}
                </div>
            </div>
            {legend && (
                <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-mb-text">
                    {drawn.map((part, index) => (
                        <li key={part.key} className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: part.tone.fill }} />
                            {part.label}
                            {/* 값은 늘 범례에. 두꺼운 막대에서 조각이 좁아 안쪽 비율을 못 적은 조각은 비율도 범례에 */}
                            <span className="tabular-nums text-mb-text-2">
                                {valueText(part)}{tall && !fits[index] && ` · ${shareText(part.value, total)}`}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            <ChartTable
                caption={`${title} 구성`}
                columns={['항목', '값', '비율']}
                rows={parts.map((part) => ({
                    key: part.key,
                    cells: [part.label, valueText(part), shareText(part.value, total)],
                }))}
            />
        </div>
    )
}
