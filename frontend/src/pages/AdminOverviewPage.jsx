import { useSearchParams } from 'react-router-dom'
import { SegmentedControl, Skeleton } from '../components/ui'
import {
    AttentionList,
    CompositionGrid,
    CompositionSkeleton,
    Kept,
    KpiPanel,
    OverviewSkeleton,
    PeopleGrid,
    RetentionPanel,
    SectionError,
    SectionTitle,
    TrendGrid,
    TrendSkeleton,
} from '../components/admin/overview/OverviewSections'
import { adminStatsUrl } from '../api/admin'
import { useApiData } from '../hooks/useApiData'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { DEFAULT_RANGE, RANGE_OPTIONS, formatMonthDayTime, parseRange } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

const RETENTION_WEEKS = 8

// 네 API를 따로 불러 구역마다 로딩·오류를 따로 둠. 한 구역이 실패해도 나머지는 보임
export default function AdminOverviewPage() {
    useDocumentTitle('관리 개요')
    const [params, setParams] = useSearchParams()
    const range = parseRange(params.get('range'))
    const overview = useRetainedData(adminStatsUrl('overview', { range }), 'Failed to fetch admin overview')
    const trends = useRetainedData(adminStatsUrl('trends', { range }), 'Failed to fetch admin trends')
    const engagement = useRetainedData(adminStatsUrl('engagement', { range }), 'Failed to fetch admin engagement')
    const retention = useRetainedData(adminStatsUrl('retention', { weeks: RETENTION_WEEKS }), 'Failed to fetch admin retention')
    const genres = useApiData('/api/genres/preferred')

    // 보는 중에 관리자 권한이 사라지면 AdminRoute와 같은 404
    if ([overview, trends, engagement, retention].some((result) => result.forbidden)) return <NotFoundPage />

    const changeRange = (next) => {
        const nextParams = new URLSearchParams(params)
        if (next === DEFAULT_RANGE) nextParams.delete('range')
        else nextParams.set('range', next)
        setParams(nextParams)
    }

    const genreLabels = Object.fromEntries((Array.isArray(genres.data) ? genres.data : []).map((genre) => [genre.code, genre.label]))
    const show = (result) => (result.data && !result.error ? result.data : null)
    const overviewData = show(overview)
    const trendsData = show(trends)
    const engagementData = show(engagement)
    const retentionData = show(retention)

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div>
                    <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">개요</h1>
                    <p className="mt-1 min-h-5 text-sm tabular-nums text-mb-text-2">
                        {overviewData && `${formatMonthDayTime(overviewData.generatedAt)} 기준`}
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

            <section aria-labelledby="admin-attention" className="mt-6">
                <h2 id="admin-attention" className="sr-only">확인할 일과 이 기간 지표</h2>
                {overview.error && <SectionError message="개요를 불러오지 못했습니다." onRetry={overview.retry} />}
                {!overview.data && !overview.error && <OverviewSkeleton />}
                {overviewData && (
                    <Kept busy={overview.busy}>
                        <AttentionList attention={overviewData.attention} generatedAt={overviewData.generatedAt} />
                        <div className="mt-8">
                            <KpiPanel overview={overviewData} />
                        </div>
                    </Kept>
                )}
            </section>

            <section aria-labelledby="admin-trends" className="mt-12">
                <SectionTitle id="admin-trends">추이</SectionTitle>
                <div className="mt-3">
                    {trends.error && <SectionError message="추이를 불러오지 못했습니다." onRetry={trends.retry} />}
                    {!trends.data && !trends.error && <TrendSkeleton />}
                    {trendsData && (
                        <Kept busy={trends.busy}>
                            <TrendGrid trends={trendsData} />
                        </Kept>
                    )}
                </div>
            </section>

            <section aria-labelledby="admin-composition" className="mt-12">
                <SectionTitle id="admin-composition">구성</SectionTitle>
                <div className="mt-3">
                    {engagement.error && <SectionError message="구성을 불러오지 못했습니다." onRetry={engagement.retry} />}
                    {!engagement.data && !engagement.error && <CompositionSkeleton />}
                    {engagementData && (
                        <Kept busy={engagement.busy}>
                            <CompositionGrid engagement={engagementData} genreLabels={genreLabels} />
                        </Kept>
                    )}
                </div>
            </section>

            <section aria-labelledby="admin-retention" className="mt-12">
                <SectionTitle id="admin-retention">재방문</SectionTitle>
                <p className="mt-1 text-sm text-mb-text-2">각 칸은 가입한 주로부터 k주째 되는 그 한 주에 한 번이라도 다시 방문한 회원입니다. 최근 {RETENTION_WEEKS}주 가입자 기준.</p>
                <div className="mt-3">
                    {retention.error && <SectionError message="재방문을 불러오지 못했습니다." onRetry={retention.retry} />}
                    {!retention.data && !retention.error && <Skeleton height={420} borderRadius={8} />}
                    {retentionData && <RetentionPanel retention={retentionData} />}
                </div>
            </section>

            <section aria-labelledby="admin-people" className="mt-12">
                <SectionTitle id="admin-people">사람</SectionTitle>
                <div className="mt-3">
                    {engagement.error && <SectionError message="회원 목록을 불러오지 못했습니다." onRetry={engagement.retry} />}
                    {!engagement.data && !engagement.error && <Skeleton height={300} borderRadius={8} />}
                    {engagementData && (
                        <Kept busy={engagement.busy}>
                            <PeopleGrid engagement={engagementData} />
                        </Kept>
                    )}
                </div>
            </section>
        </div>
    )
}
