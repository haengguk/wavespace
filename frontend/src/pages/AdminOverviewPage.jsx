import { Skeleton } from '../components/ui'
import { FlowSkeleton, Kept, SectionError, SectionTitle } from '../components/admin/AdminSection'
import AdminPageHead from '../components/admin/AdminPageHead'
import { ActivityHoursCard, ContentFlowCard, ReviewsCard } from '../components/admin/overview/OverviewActivity'
import { AttentionList, AttentionSkeleton, KpiSection, KpiSkeleton } from '../components/admin/overview/OverviewKpis'
import { MemberFlowCard, PreferredGenresCard, SignupFunnelCard, SignupMethodsCard } from '../components/admin/overview/OverviewMembers'
import { PeopleGrid, RetentionPanel } from '../components/admin/overview/OverviewPeople'
import { adminStatsUrl } from '../api/admin'
import { useApiData } from '../hooks/useApiData'
import { useRetainedData } from '../hooks/useRetainedData'
import useAdminRange from '../hooks/useAdminRange'
import useDocumentTitle from '../hooks/useDocumentTitle'
import NotFoundPage from './NotFoundPage'

const RETENTION_WEEKS = 8

// 카드 한 장 자리. 불러오는 중에는 같은 크기 뼈대, 실패하면 그 자리에서 다시 시도, 기간을 바꾸는 동안 이전 카드는 흐림
// announce=false: 같은 응답을 쓰는 앞 자리가 이미 실패를 알림. 한 API 실패에 경고가 카드 수만큼 겹쳐 읽히지 않게 함
function Slot({ result, message, announce = true, className = '', children }) {
    const data = result.data && !result.error ? result.data : null
    return (
        <div className={`min-w-0 ${className}`}>
            {result.error && <SectionError message={message} onRetry={result.retry} live={announce} />}
            {!result.data && !result.error && <FlowSkeleton className="h-full" />}
            {data && (
                <Kept busy={result.busy} className="h-full [&>*]:h-full">
                    {children(data)}
                </Kept>
            )}
        </div>
    )
}

// API를 따로 불러 구역마다 로딩·오류를 따로 둠. 한 구역이 실패해도 나머지는 보임
export default function AdminOverviewPage() {
    useDocumentTitle('관리 개요')
    const [range, changeRange] = useAdminRange()
    const overview = useRetainedData(adminStatsUrl('overview', { range }), 'Failed to fetch admin overview')
    const trends = useRetainedData(adminStatsUrl('trends', { range }), 'Failed to fetch admin trends')
    const engagement = useRetainedData(adminStatsUrl('engagement', { range }), 'Failed to fetch admin engagement')
    const activity = useRetainedData(adminStatsUrl('activity-hours', { range }), 'Failed to fetch admin activity hours')
    const retention = useRetainedData(adminStatsUrl('retention', { weeks: RETENTION_WEEKS }), 'Failed to fetch admin retention')
    const genres = useApiData('/api/genres/preferred')

    // 보는 중에 관리자 권한이 사라지면 AdminRoute와 같은 404
    if ([overview, trends, engagement, activity, retention].some((result) => result.forbidden)) return <NotFoundPage />

    const genreLabels = Object.fromEntries((Array.isArray(genres.data) ? genres.data : []).map((genre) => [genre.code, genre.label]))
    const show = (result) => (result.data && !result.error ? result.data : null)
    const overviewData = show(overview)
    const trendsData = show(trends)
    const engagementData = show(engagement)
    const retentionData = show(retention)
    const busy = overview.busy || trends.busy

    return (
        <div className="pt-6">
            <AdminPageHead title="개요" generatedAt={overviewData?.generatedAt} range={range} onRangeChange={changeRange} />

            <section aria-labelledby="admin-attention" className="mt-6">
                <h2 id="admin-attention" className="sr-only">확인할 일과 이 기간 지표</h2>
                {overview.error && <SectionError message="개요를 불러오지 못했습니다." onRetry={overview.retry} />}
                {!overview.data && !overview.error && (
                    <>
                        <AttentionSkeleton />
                        <div className="mt-8"><KpiSkeleton /></div>
                    </>
                )}
                {overviewData && (
                    <>
                        <Kept busy={overview.busy}>
                            <AttentionList attention={overviewData.attention} generatedAt={overviewData.generatedAt} />
                        </Kept>
                        {/* KPI 값은 overview, 스파크라인·리스트·들은 기록은 trends. 둘 중 하나라도 다시 부르는 동안 함께 흐림 */}
                        <Kept busy={busy} className="mt-8">
                            <KpiSection overview={overviewData} trends={trendsData} />
                        </Kept>
                        {trends.error && (
                            <div className="mt-3"><SectionError message="추이를 불러오지 못했습니다." onRetry={trends.retry} /></div>
                        )}
                    </>
                )}
            </section>

            <section aria-labelledby="admin-members" className="mt-12">
                <SectionTitle id="admin-members">회원</SectionTitle>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    <Slot result={overview} message="회원 수 변화를 불러오지 못했습니다." announce={false}>
                        {(data) => <MemberFlowCard overview={data} />}
                    </Slot>
                    <Slot result={engagement} message="가입 경로를 불러오지 못했습니다.">
                        {(data) => <SignupMethodsCard engagement={data} />}
                    </Slot>
                    <Slot result={engagement} message="선호 장르를 불러오지 못했습니다." announce={false} className="md:col-span-2 xl:col-span-1">
                        {(data) => <PreferredGenresCard engagement={data} genreLabels={genreLabels} />}
                    </Slot>
                    <Slot result={engagement} message="가입 퍼널을 불러오지 못했습니다." announce={false} className="md:col-span-2 xl:col-span-3">
                        {(data) => <SignupFunnelCard engagement={data} />}
                    </Slot>
                </div>
            </section>

            <section aria-labelledby="admin-activity" className="mt-12">
                <SectionTitle id="admin-activity">활동</SectionTitle>
                <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-3">
                    {/* 지표 칸이 보이면 추이 실패는 그 아래에서 이미 알림 */}
                    <Slot result={trends} message="콘텐츠 생성을 불러오지 못했습니다." announce={!overviewData} className="xl:col-span-2">
                        {(data) => <ContentFlowCard trends={data} />}
                    </Slot>
                    <Slot result={engagement} message="평가를 불러오지 못했습니다." announce={false}>
                        {(data) => <ReviewsCard engagement={data} />}
                    </Slot>
                    {/* 24시간 칸이 읽히도록 한 줄 전체 */}
                    <Slot result={activity} message="활동 시간대를 불러오지 못했습니다." className="xl:col-span-3">
                        {(data) => <ActivityHoursCard activity={data} />}
                    </Slot>
                </div>
            </section>

            <section aria-labelledby="admin-retention" className="mt-12">
                <SectionTitle id="admin-retention">재방문</SectionTitle>
                <p className="mt-1 text-sm text-mb-text-2">가입하고 몇 주 뒤에 다시 방문했는지 보여 줍니다. 최근 {RETENTION_WEEKS}주 동안 가입한 회원이 대상이며, 그 주에 한 번만 방문해도 셉니다.</p>
                <div className="mt-3">
                    {retention.error && <SectionError message="재방문을 불러오지 못했습니다." onRetry={retention.retry} />}
                    {!retention.data && !retention.error && <Skeleton height={420} borderRadius={8} />}
                    {retentionData && <RetentionPanel retention={retentionData} />}
                </div>
            </section>

            <section aria-labelledby="admin-people" className="mt-12">
                <SectionTitle id="admin-people">사람</SectionTitle>
                <div className="mt-3">
                    {engagement.error && <SectionError message="회원 목록을 불러오지 못했습니다." onRetry={engagement.retry} live={false} />}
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
