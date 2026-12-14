import Meter from '../charts/Meter'
import Sparkline from '../charts/Sparkline'
import { PERCENT_FROM, shareText } from '../charts/chartFormat'
import { formatSeconds } from '../jobLabels'

const TARGET_RATIO = 0.95

const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

// 건너뜀은 바로 끝나 추이를 끌어내리므로 뺌
function DurationTrend({ runs }) {
    const durations = runs
        .filter((run) => run.status !== 'SKIPPED' && run.durationSeconds != null)
        .map((run) => run.durationSeconds)
    const last = durations.at(-1)
    return (
        <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
                <span className="text-mb-text">걸린 시간</span>
                {durations.length > 0 && (
                    <span className="tabular-nums text-mb-text-2">
                        마지막 <span className="font-semibold text-mb-text">{formatSeconds(last)}</span>
                        {durations.length > 1 && ` · 중앙값 ${formatSeconds(median(durations))}`}
                    </span>
                )}
            </div>
            {durations.length > 1 ? (
                <Sparkline
                    values={durations}
                    variant="line"
                    height={32}
                    label={`최근 ${durations.length}회 걸린 시간. 가장 짧게 ${formatSeconds(Math.min(...durations))}, 가장 길게 ${formatSeconds(Math.max(...durations))}, 마지막 ${formatSeconds(last)}`}
                    className="mt-2"
                />
            ) : (
                <p className="mt-2 text-sm text-mb-text-2">
                    {durations.length === 0 ? '끝난 실행 기록이 없습니다' : '추이는 두 번째 실행부터 보입니다'}
                </p>
            )}
        </div>
    )
}

// 부분 성공은 성공으로, 건너뜀은 아무것도 안 한 실행이라 분모에서 뺌(연속 실패 계산과 같은 기준)
function SuccessRate({ counts }) {
    const succeeded = counts.succeeded + counts.partial
    const decisive = succeeded + counts.failed
    const label = '30일 성공률'
    if (decisive === 0) {
        return (
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                <span className="text-mb-text">{label}</span>
                <span className="text-mb-text-2">
                    {counts.skipped > 0 ? `건너뛴 실행만 ${counts.skipped}번입니다` : '30일 동안 끝난 실행이 없습니다'}
                </span>
            </p>
        )
    }
    // 10번 전에는 n/N만 보이고 목표 판정을 하지 않음
    const below = decisive >= PERCENT_FROM && succeeded / decisive < TARGET_RATIO
    const notes = [counts.partial > 0 && `부분 성공 ${counts.partial}번 포함`, counts.skipped > 0 && `건너뜀 ${counts.skipped}번 제외`]
        .filter(Boolean)
    return (
        <div>
            <Meter
                label={label}
                value={succeeded}
                max={decisive}
                valueText={shareText(succeeded, decisive)}
                status={below ? 'warn' : 'ok'}
                statusText={below ? '목표 아래' : null}
                target={{ value: decisive * TARGET_RATIO, label: '목표', text: '95%' }}
            />
            {notes.length > 0 && <p className="text-sm text-mb-text-2">{notes.join(' · ')}</p>}
        </div>
    )
}

export default function JobRunStats({ runs, counts, className = '' }) {
    return (
        <div className={`grid gap-x-10 gap-y-5 md:grid-cols-2 ${className}`}>
            <DurationTrend runs={runs} />
            <SuccessRate counts={counts} />
        </div>
    )
}
