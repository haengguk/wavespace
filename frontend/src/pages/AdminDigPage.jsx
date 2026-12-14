import { useSearchParams } from 'react-router-dom'
import { SegmentedControl } from '../components/ui'
import { ActionsCard, DigKpis, DigKpiSkeleton, SourcesCard, WeeklyFunnelCard } from '../components/admin/dig/DigSections'
import { FlowSkeleton, Kept, SectionError, SectionTitle } from '../components/admin/overview/OverviewSections'
import { adminStatsUrl } from '../api/admin'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { DEFAULT_RANGE, RANGE_OPTIONS, formatMonthDayTime, parseRange } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

function DigSkeleton() {
    return (
        <div aria-busy="true">
            <DigKpiSkeleton />
            <FlowSkeleton className="mt-10" />
        </div>
    )
}

// 응답 하나로 그리는 화면. 기간을 바꾸는 동안 이전 값은 자리를 지킨 채 흐림
export default function AdminDigPage() {
    useDocumentTitle('디깅 통계')
    const [params, setParams] = useSearchParams()
    const range = parseRange(params.get('range'))
    const dig = useRetainedData(adminStatsUrl('dig', { range }), 'Failed to fetch admin dig stats')

    if (dig.forbidden) return <NotFoundPage />

    const changeRange = (next) => {
        const nextParams = new URLSearchParams(params)
        if (next === DEFAULT_RANGE) nextParams.delete('range')
        else nextParams.set('range', next)
        setParams(nextParams)
    }
    const data = dig.data && !dig.error ? dig.data : null

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div>
                    <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">디깅</h1>
                    <p className="mt-1 min-h-5 text-sm tabular-nums text-mb-text-2">
                        {dig.data && `${formatMonthDayTime(dig.data.generatedAt)} 기준`}
                    </p>
                </div>
                <SegmentedControl
                    label="통계 기간"
                    items={RANGE_OPTIONS}
                    value={range}
                    onChange={changeRange}
                    className="w-full sm:mt-2 sm:w-auto"
                />
            </div>

            {dig.error && <div className="mt-6"><SectionError message="디깅 통계를 불러오지 못했습니다." onRetry={dig.retry} /></div>}
            {!dig.data && !dig.error && <div className="mt-6"><DigSkeleton /></div>}
            {data && (
                <Kept busy={dig.busy} className="mt-6">
                    <section aria-labelledby="admin-dig-now">
                        <h2 id="admin-dig-now" className="sr-only">이번 주와 이 기간 지표</h2>
                        <DigKpis data={data} />
                    </section>
                    <section aria-labelledby="admin-dig-weekly" className="mt-10">
                        <SectionTitle id="admin-dig-weekly">주간 묶음</SectionTitle>
                        <WeeklyFunnelCard data={data} className="mt-3" />
                    </section>
                    <section aria-labelledby="admin-dig-judgements" className="mt-10">
                        <SectionTitle id="admin-dig-judgements">판단</SectionTitle>
                        <div className="mt-3 grid gap-3 xl:grid-cols-3">
                            <ActionsCard data={data} className="xl:col-span-2" />
                            <SourcesCard data={data} />
                        </div>
                    </section>
                </Kept>
            )}
        </div>
    )
}
