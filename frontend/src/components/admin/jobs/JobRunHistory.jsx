import { adminJobRunsUrl } from '../../../api/admin'
import { useRetainedData } from '../../../hooks/useRetainedData'
import { Button, ErrorNotice, Skeleton } from '../../ui'
import AdminBadge from '../AdminBadge'
import {
    RUN_STATUS_LABELS,
    formatDuration,
    formatGaugeValue,
    formatRunMoment,
    runStatusTone,
    triggerText,
} from '../jobLabels'

// 데스크톱 열: 시작 | 계기 | 결과 | 걸린 시간. 좁은 화면은 두 줄로 쌓음
const COLUMNS = 'md:grid md:grid-cols-[8.5rem_7.5rem_minmax(0,1fr)_4.5rem] md:items-baseline md:gap-4'

function RunRow({ run, today }) {
    const duration = run.status === 'RUNNING' ? '' : formatDuration(run.startedAt, run.finishedAt)
    // 건너뜀 사유는 "…없어 건너뜀"처럼 상태를 이미 담고 있어 상태 글자를 겹쳐 쓰지 않음
    const statusLabel = run.status === 'SKIPPED' && run.summary ? null : RUN_STATUS_LABELS[run.status] ?? run.status
    return (
        <li className={`px-3 py-2.5 text-sm ${COLUMNS}`}>
            <span className="flex flex-wrap gap-x-2 md:contents">
                <time dateTime={run.startedAt} className="tabular-nums text-mb-text">{formatRunMoment(run.startedAt, today)}</time>
                <span className="text-mb-text-2">{triggerText(run)}</span>
            </span>
            <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:mt-0">
                {statusLabel && <AdminBadge tone={runStatusTone(run.status)} size="sm" dot>{statusLabel}</AdminBadge>}
                {run.summary && <span className="min-w-0 break-words text-mb-text-2">{run.summary}</span>}
                {duration && <span className="text-mb-text-2 md:hidden">{duration}</span>}
                {/* 오류 문구는 요약과 섞이지 않게 제 줄에 */}
                {run.error && <span className="w-full min-w-0 break-words text-mb-danger">{run.error}</span>}
            </span>
            <span className="hidden text-right tabular-nums text-mb-text-2 md:block">
                {duration && <><span className="sr-only">걸린 시간 </span>{duration}</>}
            </span>
        </li>
    )
}

const HISTORY_SIZE = 10

// 펼친 행에서만 불러옴. 행이 다시 그려질 때(실행이 끝남) 부모가 key를 바꿔 새로 받음
export default function JobRunHistory({ job, today }) {
    const runs = useRetainedData(adminJobRunsUrl(job, HISTORY_SIZE), 'Failed to fetch job runs')
    const items = runs.data?.items
    // 10회보다 적으면 그게 기록 전부라 목록이 짧은 이유(기록 시작일)를 밝힘
    const firstDay = items && items.length > 0 && items.length < HISTORY_SIZE
        ? items[items.length - 1].startedAt.slice(0, 10)
        : null

    return (
        <section aria-label="최근 실행" className="mt-5">
            <h3 className="text-title font-semibold text-mb-text">최근 실행</h3>
            {runs.error && (
                <div className="mt-2 flex items-center gap-2">
                    <ErrorNotice>실행 기록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="px-3" onClick={runs.retry}>다시 시도</Button>
                </div>
            )}
            {!items && !runs.error && (
                <div aria-busy="true" className="mb-admin-nest mt-2 space-y-2 rounded-lg p-3">
                    <Skeleton height={16} width="70%" />
                    <Skeleton height={16} width="55%" />
                </div>
            )}
            {items && items.length === 0 && (
                <p className="mb-admin-nest mt-2 rounded-lg px-3 py-3 text-sm text-mb-text-2">아직 실행 기록이 없습니다</p>
            )}
            {items && items.length > 0 && (
                <>
                    <div aria-hidden="true" className={`mt-2 hidden px-3 pb-1 text-sm text-mb-text-2 ${COLUMNS}`}>
                        <span>시작</span>
                        <span>계기</span>
                        <span>결과</span>
                        <span className="text-right">걸린 시간</span>
                    </div>
                    <ul className="mb-admin-nest mt-2 divide-y divide-mb-border rounded-lg md:mt-0">
                        {items.map((run) => <RunRow key={run.id} run={run} today={today} />)}
                    </ul>
                    {firstDay && (
                        <p className="mt-2 text-sm text-mb-text-2">
                            {formatGaugeValue(firstDay, today)}부터 기록한 {items.length}회 전부입니다.
                        </p>
                    )}
                </>
            )}
        </section>
    )
}
