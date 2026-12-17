import { useState } from 'react'
import { formatCount, formatMonthDay } from '../../utils/adminStats'
import ChartLive from './charts/ChartLive'
import { addDays, daysBetween, formatVisitDay } from './userLabels'

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']
// 요일 이름은 한 줄 건너 적음(칸이 작아 모두 적으면 붙음)
const SHOWN_WEEKDAYS = new Set([0, 2, 4])
const RECENT_DAYS = 30
const STATE_TEXT = { before: '기록 전', visited: '방문', away: '방문 안 함' }
// 화살표: 좌우는 한 주, 위아래는 하루
const MOVES = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }

const monthOf = (day) => Number(day.slice(5, 7))

// 주가 바뀌며 달이 바뀐 열에만 달 이름. 바로 다음 열과 겹치면 첫 열 이름은 생략
function monthMarks(weekStarts) {
    const marks = weekStarts.map((day, index) => (index === 0 || monthOf(day) !== monthOf(weekStarts[index - 1]) ? `${monthOf(day)}월` : null))
    if (marks[0] && marks.slice(1, 3).some(Boolean)) marks[0] = null
    return marks
}

// 월별 방문한 날 수(화면 읽기용). 기록 전 달은 빼고 오래된 달부터
function monthlyCounts(days, visited, before) {
    const counts = new Map()
    days.forEach((day) => {
        if (before(day)) return
        const key = day.slice(0, 7)
        counts.set(key, (counts.get(key) ?? 0) + (visited.has(day) ? 1 : 0))
    })
    return [...counts].map(([key, count]) => `${Number(key.slice(5))}월 ${count}일`).join(', ')
}

// 26주 방문 달력. 열은 주(왼쪽이 오래된 주, 맨 오른쪽이 이번 주), 행은 요일(월~일).
// 방문한 날 강조색, 안 온 날은 흰 카드에 묻히지 않게 0건 자국 색 테두리를 두른 빈 칸, 서비스 방문 기록이 시작되기 전은 회색 칸, 오늘 뒤는 비움.
// 뜻은 위 요약 문장과 화면 읽기용 월별 방문 수가 전하고, 날짜별 값은 차트와 같은 커서로 봄
// (달력 전체가 탭 한 칸, 화살표로 날짜 이동, Esc로 닫음. 마우스는 올린 칸, 터치는 누른 칸). 고른 날은 범례 줄 오른쪽에 글자로
export default function VisitCalendar({ visits }) {
    const [active, setActive] = useState(null)
    const [focused, setFocused] = useState(false)
    const { from, to, dates, visitsSince, lastVisitDate } = visits
    const visited = new Set(dates)
    const weeks = Math.floor(daysBetween(from, to) / 7) + 1
    const weekStarts = Array.from({ length: weeks }, (_, week) => addDays(from, week * 7))
    const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index))
    const before = (day) => !visitsSince || day < visitsSince
    const recordedDays = days.filter((day) => !before(day)).length
    const recentFrom = addDays(to, -(RECENT_DAYS - 1))
    const recentVisits = dates.filter((day) => day >= recentFrom).length
    const hasGap = recordedDays < days.length
    const last = lastVisitDate ? formatVisitDay(lastVisitDate, to) : null
    const marks = monthMarks(weekStarts)

    const stateOf = (day) => {
        if (day > to) return 'future'
        if (before(day)) return 'before'
        return visited.has(day) ? 'visited' : 'away'
    }
    const shown = active && active >= from && active <= to ? active : null
    const activeText = shown && `${formatMonthDay(shown)} · ${STATE_TEXT[stateOf(shown)]}`
    const dayAt = (event) => event.target.closest?.('[data-day]')?.dataset.day ?? null
    const onKeyDown = (event) => {
        if (event.key === 'Escape') {
            setActive(null)
            return
        }
        const step = MOVES[event.key]
        if (!step) return
        event.preventDefault()
        const next = addDays(shown ?? to, step)
        setActive(next < from ? from : next > to ? to : next)
    }

    return (
        <div>
            <p className="text-body text-mb-text">
                <span className="font-semibold tabular-nums">
                    {recordedDays === 0 ? '방문 기록 시작 전' : `${formatCount(recordedDays)}일 중 ${formatCount(dates.length)}일 방문`}
                </span>
                {recordedDays > 0 && <span className="text-mb-text-2"> · 최근 {RECENT_DAYS}일 {recentVisits}일</span>}
                <span className="text-mb-text-2"> · {last ? `마지막 방문 ${last}` : '방문 기록 없음'}</span>
            </p>
            {/* 375 폭에서 칸이 9px 안팎. 넓은 화면에서도 칸은 16px까지만 키워 달력이 늘어지지 않게 함 */}
            <div
                role="img"
                aria-label={`최근 ${weeks}주 방문 달력`}
                tabIndex={0}
                onFocus={() => {
                    setFocused(true)
                    setActive((current) => current ?? to)
                }}
                onBlur={() => {
                    setFocused(false)
                    setActive(null)
                }}
                onKeyDown={onKeyDown}
                onPointerMove={(event) => { if (event.pointerType === 'mouse') setActive(dayAt(event)) }}
                onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActive(null) }}
                onPointerDown={(event) => { if (event.pointerType !== 'mouse') setActive(dayAt(event)) }}
                className="mt-3 grid max-w-[32rem] cursor-default gap-[3px] rounded-sm text-sm text-mb-text-2"
                style={{ gridTemplateColumns: `1.25rem repeat(${weeks}, minmax(0, 1fr))` }}
            >
                <span />
                {marks.map((mark, week) => (
                    <span key={weekStarts[week]} className="relative h-5">
                        {mark && <span className="absolute left-0 top-0 whitespace-nowrap">{mark}</span>}
                    </span>
                ))}
                {WEEKDAYS.map((weekday, row) => (
                    <Row key={weekday} weekday={weekday} row={row} weekStarts={weekStarts} stateOf={stateOf} active={shown} />
                ))}
            </div>
            <ChartLive text={focused && activeText} />
            <div aria-hidden="true" className="mt-2 flex max-w-[32rem] flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mb-text-2">
                <Legend className="bg-mb-accent">방문</Legend>
                <Legend className="border border-[color:var(--mb-viz-zero)] bg-mb-surface">안 옴</Legend>
                {hasGap && visitsSince && <Legend className="bg-[var(--mb-viz-track)]">{formatMonthDay(visitsSince)} 기록 시작 전</Legend>}
                {activeText && <span className="ml-auto font-semibold tabular-nums text-mb-text">{activeText}</span>}
            </div>
            {recordedDays > 0 && <p className="sr-only">월별 방문한 날: {monthlyCounts(days, visited, before)}</p>}
        </div>
    )
}

function Row({ weekday, row, weekStarts, stateOf, active }) {
    return (
        <>
            {/* 줄 높이는 칸이 정함. 글자는 칸보다 커서 줄 가운데에 띄워 둠(이름 줄 사이에 빈 줄이 있어 겹치지 않음) */}
            <span className="relative">
                {SHOWN_WEEKDAYS.has(row) && <span className="absolute inset-y-0 left-0 flex items-center leading-none">{weekday}</span>}
            </span>
            {weekStarts.map((weekStart) => {
                const day = addDays(weekStart, row)
                const state = stateOf(day)
                if (state === 'future') return <span key={day} />
                return (
                    <span
                        key={day}
                        data-day={day}
                        className={`aspect-square rounded-[2px] ${{
                            visited: 'bg-mb-accent',
                            away: 'border border-[color:var(--mb-viz-zero)] bg-mb-surface',
                            before: 'bg-[var(--mb-viz-track)]',
                        }[state]} ${day === active ? 'outline outline-2 outline-offset-1 outline-mb-text' : ''}`}
                    />
                )
            })}
        </>
    )
}

function Legend({ className, children }) {
    return (
        <span className="inline-flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded-[2px] ${className}`} />
            {children}
        </span>
    )
}
