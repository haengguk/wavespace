import { formatMonthDay } from '../../utils/adminStats'
import { addDays, daysBetween, formatVisitDay } from './userLabels'

// 최근 30일 방문 칸. 방문한 날 코발트, 안 온 날 헤어라인 빈 칸, 서비스 방문 기록이 시작되기 전은 회색 칸(안 온 날과 구분).
// 오늘이 오른쪽 끝. 칸은 장식이고 뜻은 위 요약 문장과 화면 읽기용 방문일 목록이 전함
export default function VisitStrip({ visits }) {
    const { from, to, dates, visitsSince, lastVisitDate } = visits
    const visited = new Set(dates)
    const length = daysBetween(from, to) + 1
    const days = Array.from({ length }, (_, index) => addDays(from, index))
    const before = (day) => !visitsSince || day < visitsSince
    const recordedDays = days.filter((day) => !before(day)).length
    const hasGap = recordedDays < length
    const last = lastVisitDate ? formatVisitDay(lastVisitDate, to) : null

    return (
        <div>
            <p className="text-body text-mb-text">
                <span className="font-semibold tabular-nums">
                    {recordedDays === 0 ? '방문 기록 시작 전' : `${recordedDays}일 중 ${dates.length}일 방문`}
                </span>
                <span className="text-mb-text-2"> · {last ? `마지막 방문 ${last}` : '방문 기록 없음'}</span>
            </p>
            {/* 375 폭에서 칸이 8px 안팎이라 4px 라운드면 알약이 되어 모서리를 2px로 */}
            <div className="mt-3 flex gap-[3px]" aria-hidden="true">
                {days.map((day) => {
                    const state = before(day) ? 'before' : visited.has(day) ? 'visited' : 'away'
                    const label = `${formatMonthDay(day)} · ${{ before: '기록 전', visited: '방문', away: '방문 안 함' }[state]}`
                    return (
                        <span
                            key={day}
                            title={label}
                            className={`h-7 min-w-0 flex-1 rounded-sm sm:rounded ${{
                                visited: 'bg-mb-accent',
                                away: 'border border-mb-border bg-mb-surface',
                                before: 'bg-mb-surface-2',
                            }[state]}`}
                        />
                    )
                })}
            </div>
            <div className="mt-1.5 flex justify-between text-sm text-mb-text-2" aria-hidden="true">
                <span>{formatMonthDay(from)}</span>
                <span>오늘</span>
            </div>
            {hasGap && visitsSince && (
                <p className="mt-1 text-sm text-mb-text-2">회색 칸은 방문 기록을 시작한 {formatMonthDay(visitsSince)} 이전입니다</p>
            )}
            {dates.length > 0 && <p className="sr-only">방문한 날: {dates.map(formatMonthDay).join(', ')}</p>}
        </div>
    )
}
