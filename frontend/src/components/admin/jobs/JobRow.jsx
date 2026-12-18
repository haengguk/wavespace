import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button, InfoGrid } from '../../ui'
import AdminBadge from '../AdminBadge'
import JobRunHistory from './JobRunHistory'
import JobRunStats from './JobRunStats'
import RunStrip from './RunStrip'
import {
    RUN_STATUS_LABELS,
    formatDuration,
    formatElapsed,
    formatGaugeValue,
    formatRunMoment,
    runStatusTone,
} from '../jobLabels'

function scheduleLine(job, today) {
    if (!job.enabled) return `${job.schedule} · 이 서버에서 꺼짐`
    if (!job.nextRunAt) return job.schedule
    return `${job.schedule} · 다음 실행 ${formatRunMoment(job.nextRunAt, today)}`
}

function StatusBadge({ status, children }) {
    return <AdminBadge tone={runStatusTone(status)} size="sm" dot>{children}</AdminBadge>
}

// 오른쪽 결과 한 줄. 실행 중이면 경과만, 아니면 마지막 실행의 시각 · 결과 · 걸린 시간
function ResultLine({ job, today, now }) {
    if (job.running) {
        return (
            <StatusBadge status="RUNNING">실행 중 · {formatElapsed(job.running.startedAt, now)}</StatusBadge>
        )
    }
    const run = job.lastRun
    if (!run) return <span className="text-mb-text-2">아직 실행 기록 없음</span>
    const failed = run.status === 'FAILED'
    const status = failed && job.consecutiveFailures > 1
        ? `실패 · ${job.consecutiveFailures}회 연속`
        : RUN_STATUS_LABELS[run.status] ?? run.status
    const duration = formatDuration(run.startedAt, run.finishedAt)
    // 건너뜀은 연속 실패를 끊지 않아, 마지막이 건너뜀이어도 남은 실패를 함께 보임
    const failingBehind = !failed && job.consecutiveFailures > 0
    return (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-mb-text-2 md:justify-end">
            <span>{formatRunMoment(run.startedAt, today)}</span>
            <StatusBadge status={run.status}>{status}</StatusBadge>
            {duration && <span>{duration}</span>}
            {failingBehind && <StatusBadge status="FAILED">실패 {job.consecutiveFailures}회 연속</StatusBadge>}
        </span>
    )
}

function ManualRun({ job, onRun }) {
    const reasonId = useId()
    if (!job.manual) {
        return <p className="mt-5 text-sm text-mb-text-2">정리 작업은 예약으로만 실행합니다.</p>
    }
    const { allowed, reason } = job.manual
    return (
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <Button
                variant="secondary"
                disabled={!allowed}
                onClick={() => onRun(job)}
                aria-describedby={allowed ? undefined : reasonId}
                className="self-start"
            >
                지금 실행
            </Button>
            {!allowed && reason && <p id={reasonId} className="text-sm text-mb-text-2">{reason}</p>}
        </div>
    )
}

// 작업 하나. 접혀 있으면 이름·예약·마지막 결과, 펼치면 지표·최근 실행·지금 실행
export default function JobRow({ job, today, now, expanded, onToggle, onRun }) {
    const panelId = useId()
    // 한 번 펼친 뒤에는 접어도 이력을 남겨 접힘 전환 동안 내용이 비지 않게 함
    const [opened, setOpened] = useState(expanded)
    if (expanded && !opened) setOpened(true)

    const gauges = job.gauges.map((gauge) => ({
        label: gauge.label,
        value: (
            <>
                {formatGaugeValue(gauge.value, today)}
                {gauge.hint && <span className="block text-balance text-mb-text-2">{gauge.hint}</span>}
            </>
        ),
    }))
    // 실행이 끝나 마지막 기록이 바뀌면 이력을 새로 받음
    const historyKey = `${job.job}-${job.lastRun?.id ?? 'none'}-${job.running?.id ?? 'idle'}`

    return (
        <li id={`job-${job.job}`} className="scroll-mt-24">
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={expanded}
                aria-controls={panelId}
                className="flex w-full items-start gap-3 px-4 py-4 text-left transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] md:items-center md:px-5"
            >
                <span className="flex min-w-0 flex-1 flex-col gap-1 md:flex-row md:items-center md:gap-6">
                    <span className="min-w-0 flex-1">
                        <span className="block text-title font-semibold text-mb-text">{job.label}</span>
                        <span className="mt-0.5 block text-sm tabular-nums text-mb-text-2">{scheduleLine(job, today)}</span>
                    </span>
                    <span className="flex flex-col gap-2 text-sm tabular-nums md:items-end md:text-right">
                        <ResultLine job={job} today={today} now={now} />
                        <RunStrip runs={job.recentRuns} />
                    </span>
                </span>
                <ChevronDown
                    className="mb-chevron-flip mt-0.5 h-5 w-5 shrink-0 text-mb-text-2 md:mt-0"
                    data-flipped={expanded ? '' : undefined}
                    aria-hidden="true"
                />
            </button>

            <div id={panelId} className="mb-reveal" data-open={expanded || undefined} inert={!expanded}>
                <div className="min-h-0 overflow-hidden">
                    <div className="mb-admin-panel px-4 pb-5 pt-1 md:px-5">
                        <JobRunStats runs={job.recentRuns} counts={job.runs30d} className="mb-2 mt-4" />
                        {gauges.length > 0 && <InfoGrid items={gauges} className="text-sm [&_dt]:shrink-0 [&_dt]:whitespace-nowrap [&_dt]:font-normal [&_dt]:text-mb-text-2 [&_dd]:text-mb-text" />}
                        {opened && <JobRunHistory key={historyKey} job={job.job} today={today} />}
                        <ManualRun job={job} onRun={onRun} />
                    </div>
                </div>
            </div>
        </li>
    )
}
