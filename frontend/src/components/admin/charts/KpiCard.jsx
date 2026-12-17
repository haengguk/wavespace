import { ArrowDownRight, ArrowUpRight, ChevronDown } from 'lucide-react'
import { RollingNumber } from '../../ui'
import { formatCount } from '../../../utils/adminStats'
import Sparkline from './Sparkline'
import { describeChange } from './chartFormat'

const VERDICT_CLASS = {
    good: 'font-semibold text-[color:var(--mb-adm-good-text)]',
    bad: 'font-semibold text-mb-danger',
}

// 증감은 화살표와 글자로 읽고, goodWhen('up'|'down')을 준 지표만 좋아진 쪽 초록·나빠진 쪽 빨강 굵은 글자를 더함.
// 큰 값은 세로로 맞출 열이 없어 비례 숫자, 기간을 바꾸면 바뀐 자리만 구름
function Delta({ change, previous, unit, compareLabel, goodWhen, format }) {
    if (!change) return null
    const Icon = change.direction > 0 ? ArrowUpRight : change.direction < 0 ? ArrowDownRight : null
    const verdict = goodWhen && change.direction !== 0
        ? ((change.direction > 0) === (goodWhen === 'up') ? 'good' : 'bad')
        : null
    return (
        <span
            data-verdict={verdict ?? undefined}
            className={`inline-flex items-center gap-0.5 text-sm ${VERDICT_CLASS[verdict] ?? 'text-mb-text-2'}`}
        >
            {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
            <span aria-hidden="true">{change.amount}</span>
            <span className="sr-only">
                , {compareLabel} {format(previous)}{unit}보다 {change.spoken}
                {verdict === 'bad' ? ', 나빠짐' : verdict === 'good' ? ', 좋아짐' : ''}
            </span>
        </span>
    )
}

// 열 수는 rem 최소 폭으로 정함. 평소엔 2·3·4·6열 그대로, 글자를 키우면 숫자가 칸을 넘기 전에 열이 줄어듦(md·xl도 같은 규칙)
const UP_TO_TWO = 'grid-cols-[repeat(auto-fit,minmax(min(100%,max(7rem,calc((100%_-_1px)/2))),1fr))]'
const UP_TO_THREE = 'grid-cols-[repeat(auto-fit,minmax(min(100%,max(5.5rem,calc((100%_-_2px)/3))),1fr))]'
const MD_UP_TO_THREE = 'md:grid-cols-[repeat(auto-fit,minmax(min(100%,max(9rem,calc((100%_-_2px)/3))),1fr))]'
const MD_UP_TO_FOUR = 'md:grid-cols-[repeat(auto-fit,minmax(min(100%,max(9rem,calc((100%_-_3px)/4))),1fr))]'
const XL_UP_TO_SIX = 'xl:grid-cols-[repeat(auto-fit,minmax(min(100%,max(9rem,calc((100%_-_5px)/6))),1fr))]'

const GRID_COLUMNS = {
    3: UP_TO_THREE,
    4: `${UP_TO_TWO} ${MD_UP_TO_FOUR}`,
    6: `${UP_TO_TWO} ${MD_UP_TO_THREE} ${XL_UP_TO_SIX}`,
}

// 카드들을 흰 카드 하나에 담아 1px 선으로 나눔(선·테두리는 admin.css의 .mb-admin-kpis). 스파크라인이 줄마다 바닥에 맞도록 칸 높이를 맞춤
export function KpiGrid({ columns = 4, className = '', children }) {
    return (
        <div className={`mb-admin-kpis grid gap-px overflow-hidden ${GRID_COLUMNS[columns] ?? GRID_COLUMNS[4]} ${className}`}>
            {children}
        </div>
    )
}

// 지금 값 하나 + 이전 기간 대비 + 흐름. trend는 스파크라인(마지막 칸이 이 기간 끝).
// format: 값 표기(기본 천 단위 쉼표). 평균 별점처럼 아래 차트가 소수 한 자리면 같은 자릿수로.
// onSelect를 주면 카드 전체가 아래 큰 시계열을 펼치는 단추(selected = 펼침, controls = 펼친 칸 id).
// 누를 수 있다는 표시는 오른쪽 위 꺾쇠. 펼친 카드는 꺾쇠가 위로 돌고 이름과 함께 파랑, 면은 옅은 파랑에 파란 안쪽 테두리(.mb-admin-kpis > [data-selected])
export default function KpiCard({
    label,
    value,
    previous,
    unit = '',
    format = formatCount,
    compareLabel = '이전 기간',
    goodWhen,
    note,
    trend,
    trendVariant = 'bar',
    onSelect,
    selected = false,
    controls,
    className = '',
}) {
    const change = describeChange({ value, previous, unit, format })
    const body = (
        <>
            <span className={`block text-sm ${selected ? 'font-semibold text-mb-accent-text' : 'text-mb-text-2'} ${onSelect ? 'pr-6' : ''}`}>{label}</span>
            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                <span className="whitespace-nowrap text-stat font-bold leading-tight text-mb-text proportional-nums">
                    {value == null ? '—' : <RollingNumber value={format(value)} />}
                    {value != null && unit && <span className="ml-0.5 text-sm font-normal text-mb-text-2">{unit}</span>}
                </span>
                <Delta change={change} previous={previous} unit={unit} compareLabel={compareLabel} goodWhen={goodWhen} format={format} />
            </span>
            {note && <span className="mt-0.5 block text-sm text-mb-text-2">{note}</span>}
            {trend && <Sparkline values={trend} variant={trendVariant} className="mt-auto pt-3" />}
        </>
    )

    const frame = `flex min-w-0 flex-col bg-[var(--mb-fill)] px-4 py-4 text-left md:px-5 ${className}`
    if (!onSelect) return <div className={frame}>{body}</div>
    return (
        <button
            type="button"
            aria-expanded={selected}
            aria-controls={controls}
            onClick={onSelect}
            data-selected={selected || undefined}
            className={`${frame} relative transition-colors focus-visible:outline-offset-[-2px]`}
        >
            <ChevronDown
                aria-hidden="true"
                className={`absolute right-3 top-4 h-4 w-4 transition-transform md:right-4 ${selected ? 'rotate-180 text-mb-accent-text' : 'text-mb-text-2'}`}
            />
            {body}
        </button>
    )
}
