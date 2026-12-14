import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ADMIN_JOBS_URL, fetchJobRun } from '../api/admin'
import JobRow from '../components/admin/jobs/JobRow'
import JobRunDialog from '../components/admin/jobs/JobRunDialog'
import { RunStripLegend } from '../components/admin/jobs/RunStrip'
import BarSeries from '../components/admin/charts/BarSeries'
import Gauge from '../components/admin/charts/Gauge'
import { RUN_STATUS_LABELS, formatRunMoment } from '../components/admin/jobLabels'
import { withObjectParticle } from '../components/admin/reportLabels'
import { Button, ErrorNotice, Skeleton } from '../components/ui'
import { useToast } from '../context/toastState'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { JOB_LABELS, formatCount } from '../utils/adminStats'
import { logError } from '../utils/logError'
import NotFoundPage from './NotFoundPage'

const POLL_MS = 5000
// 화면을 연 채로 자정을 넘겨도 오늘·어제 표기가 맞도록 시계만 다시 읽는 간격(요청 없음)
const CLOCK_MS = 60_000
const GROUPS = [
    { key: 'EXTERNAL', title: '외부 데이터' },
    { key: 'GENERATE', title: '생성' },
    { key: 'CLEANUP', title: '정리' },
]

const CARD = 'mb-tile'

// 기기 시각 기준 YYYY-MM-DD. 서버 시각 문자열과 같은 달력으로 비교
function dayOf(time) {
    const date = new Date(time)
    const pad = (value) => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function finishedToast(run) {
    const name = JOB_LABELS[run.job] ?? run.job
    if (run.status === 'FAILED') return `${name} 실행이 실패로 끝났습니다.`
    return `${name} 실행이 끝났습니다. 결과는 ${RUN_STATUS_LABELS[run.status] ?? run.status}입니다.`
}

function JobsSkeleton() {
    return (
        <div aria-busy="true" className="mt-8">
            <Skeleton width={96} height={22} />
            <div className={`mt-3 overflow-hidden ${CARD}`}>
                {Array.from({ length: 5 }, (_, index) => (
                    <div key={index} className="flex items-center gap-4 border-b border-mb-border px-4 py-4 last:border-b-0 md:px-5">
                        <div className="flex-1">
                            <Skeleton width="35%" height={18} />
                            <Skeleton width="50%" height={14} className="mt-1" />
                        </div>
                        <Skeleton width={160} height={14} className="hidden md:block" />
                    </div>
                ))}
            </div>
        </div>
    )
}

// 최근 14일 중 한도·정지로 보내지 못한 호출이 있던 날
function blockedNote(days) {
    const blocked = days.filter((day) => day.blocked > 0)
    if (blocked.length === 0) return '최근 14일 동안 한도·정지로 거절한 호출이 없습니다'
    const total = blocked.reduce((sum, day) => sum + day.blocked, 0)
    return `최근 14일 중 ${blocked.length}일, 모두 ${formatCount(total)}회를 한도·정지로 거절했습니다`
}

function SetlistUsage({ setlistFm, today }) {
    const days = setlistFm.recentDays ?? []
    return (
        <section aria-labelledby="admin-jobs-external" className="mt-10">
            <h2 id="admin-jobs-external" className="text-xl font-semibold text-mb-text">외부 API</h2>
            <div className={`mt-3 p-4 md:p-5 ${CARD}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-title font-semibold text-mb-text">setlist.fm</h3>
                    {!setlistFm.configured && <span className="text-body text-mb-text-2">키가 없어 쓰지 않습니다</span>}
                </div>
                {setlistFm.pausedUntil && (
                    <p className="mt-1 text-sm font-semibold text-mb-text">
                        {formatRunMoment(setlistFm.pausedUntil, today)}까지 호출 정지
                    </p>
                )}
                {setlistFm.configured && (
                    <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-[15rem_minmax(0,1fr)]">
                        <Gauge
                            label="오늘 호출"
                            value={setlistFm.usedToday}
                            max={setlistFm.dailyLimit}
                            unit="회"
                            dangerText="한도 도달, 0시까지 거절"
                        />
                        <div className="min-w-0">
                            <p className="flex items-baseline justify-between gap-3 text-sm">
                                <span className="text-mb-text">최근 14일</span>
                                <span className="tabular-nums text-mb-text-2">{formatCount(days.reduce((sum, day) => sum + day.calls, 0))}회</span>
                            </p>
                            <BarSeries
                                title="최근 14일 호출"
                                points={days.map((day) => ({ date: day.date, value: day.calls }))}
                                noun="회"
                                periodLabel="최근 14일"
                                emptyText="최근 14일 동안 호출이 없습니다"
                                height={96}
                                heading={false}
                            />
                            <p className="mt-2 text-sm text-mb-text-2">{blockedNote(days)}</p>
                        </div>
                    </div>
                )}
                <p className="mt-4 text-sm text-mb-text-2">세트리스트 화면이 부를 때마다 셉니다. 하루 한도는 한국 시간 0시에 새로 시작합니다.</p>
            </div>
        </section>
    )
}

export default function AdminJobsPage() {
    useDocumentTitle('작업')
    const location = useLocation()
    const toast = useToast()
    const jobs = useRetainedData(ADMIN_JOBS_URL, 'Failed to fetch admin jobs')
    const [now, setNow] = useState(() => Date.now())
    const today = dayOf(now)
    const [dialogJob, setDialogJob] = useState(null)
    // 개요·관리 기록에서 #작업으로 오면 그 행을 펼침. 같은 화면에서 주소의 # 부분만 바뀌어도 따라감
    const [expanded, setExpanded] = useState(() => location.hash.slice(1) || null)
    const [syncedHash, setSyncedHash] = useState(location.hash)
    if (location.hash !== syncedHash) {
        setSyncedHash(location.hash)
        if (location.hash) setExpanded(location.hash.slice(1))
    }

    const data = jobs.data
    const items = data?.jobs ?? []
    const runningKey = items.filter((job) => job.running).map((job) => job.running.id).join(',')

    // 폴링 효과가 매번 다시 걸리지 않도록 최신 retry·toast를 ref로 넘김
    const latest = useRef({ retry: jobs.retry, toast })
    useEffect(() => {
        latest.current = { retry: jobs.retry, toast }
    })

    // 실행 중인 작업이 있고 화면이 보이는 동안만 5초마다 그 실행을 다시 읽음. 끝나면 토스트와 목록 갱신
    useEffect(() => {
        if (!runningKey) return undefined
        const ids = runningKey.split(',')
        let cancelled = false
        const tick = () => {
            if (document.visibilityState !== 'visible') return
            setNow(Date.now())
            Promise.all(ids.map((id) => fetchJobRun(id).catch((error) => {
                logError('Failed to poll job run', error)
                return null
            }))).then((runs) => {
                if (cancelled) return
                const finished = runs.filter((run) => run && run.status !== 'RUNNING')
                if (finished.length === 0) return
                finished.forEach((run) => latest.current.toast(finishedToast(run)))
                latest.current.retry()
            })
        }
        const timer = setInterval(tick, POLL_MS)
        const onVisibility = () => {
            if (document.visibilityState === 'visible') tick()
        }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            cancelled = true
            clearInterval(timer)
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [runningKey])

    useEffect(() => {
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') setNow(Date.now())
        }, CLOCK_MS)
        return () => clearInterval(timer)
    }, [])

    // #작업으로 열었으면 목록이 그려진 뒤 그 행으로 한 번 이동
    const scrolledFor = useRef(null)
    useEffect(() => {
        if (!data || !expanded || scrolledFor.current === syncedHash) return
        scrolledFor.current = syncedHash
        if (syncedHash) document.getElementById(`job-${expanded}`)?.scrollIntoView({ block: 'start' })
    }, [data, expanded, syncedHash])

    if (jobs.forbidden) return <NotFoundPage />

    const externalOff = items.length > 0 && items.filter((job) => job.group === 'EXTERNAL').every((job) => !job.enabled)

    const started = (job) => {
        setDialogJob(null)
        setExpanded(job.job)
        setNow(Date.now())
        toast(`${withObjectParticle(JOB_LABELS[job.job] ?? job.label)} 시작했습니다.`)
        jobs.retry()
    }

    return (
        <div className="pt-6">
            <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">작업</h1>
            <p className="mt-2 text-sm text-mb-text-2">예약 시각은 한국 시간입니다.</p>
            {externalOff && (
                <p className="mt-1 text-sm text-mb-text-2">이 서버에서는 외부 데이터 동기화가 꺼져 있어 예약 실행도 수동 실행도 하지 않습니다.</p>
            )}

            {jobs.error && (
                <div className="mt-6 flex items-center gap-2">
                    <ErrorNotice>{data ? '최신 상태를 불러오지 못했습니다.' : '작업 목록을 불러오지 못했습니다.'}</ErrorNotice>
                    <Button variant="ghost" className="px-3" onClick={jobs.retry}>다시 시도</Button>
                </div>
            )}
            {!data && !jobs.error && <JobsSkeleton />}

            {data && (
                <div className="mb-results" aria-busy={jobs.busy}>
                    <RunStripLegend className="mt-6" />
                    {GROUPS.map((group) => {
                        const groupJobs = items.filter((job) => job.group === group.key)
                        if (groupJobs.length === 0) return null
                        const headingId = `admin-jobs-${group.key}`
                        return (
                            <section key={group.key} aria-labelledby={headingId} className="mt-8">
                                <h2 id={headingId} className="text-xl font-semibold text-mb-text">{group.title}</h2>
                                <ul className={`mt-3 divide-y divide-mb-border overflow-hidden ${CARD}`}>
                                    {groupJobs.map((job) => (
                                        <JobRow
                                            key={job.job}
                                            job={job}
                                            today={today}
                                            now={now}
                                            expanded={expanded === job.job}
                                            onToggle={() => setExpanded((current) => (current === job.job ? null : job.job))}
                                            onRun={setDialogJob}
                                        />
                                    ))}
                                </ul>
                            </section>
                        )
                    })}
                    <SetlistUsage setlistFm={data.external.setlistFm} today={today} />
                </div>
            )}

            {dialogJob && (
                <JobRunDialog
                    job={dialogJob}
                    onCancel={() => setDialogJob(null)}
                    onStarted={started}
                    onBlocked={jobs.retry}
                />
            )}
        </div>
    )
}
