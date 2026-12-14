import { ContentKpiSkeleton, ContentKpis, LikesCard, RatingTrendCard, ReviewFlowCard } from '../components/admin/content/ContentSections'
import { FlowSkeleton, Kept, SectionError, SectionTitle } from '../components/admin/AdminSection'
import AdminPageHead from '../components/admin/AdminPageHead'
import { adminStatsUrl } from '../api/admin'
import { useRetainedData } from '../hooks/useRetainedData'
import useAdminRange from '../hooks/useAdminRange'
import useDocumentTitle from '../hooks/useDocumentTitle'
import NotFoundPage from './NotFoundPage'

// 응답 하나로 그리는 화면. 기간을 바꾸는 동안 이전 값은 자리를 지킨 채 흐림
export default function AdminContentPage() {
    useDocumentTitle('콘텐츠 통계')
    const [range, changeRange] = useAdminRange()
    const content = useRetainedData(adminStatsUrl('content', { range }), 'Failed to fetch admin content stats')

    if (content.forbidden) return <NotFoundPage />

    const data = content.data && !content.error ? content.data : null

    return (
        <div className="pt-6">
            <AdminPageHead title="콘텐츠" generatedAt={data?.generatedAt} range={range} onRangeChange={changeRange} />

            {content.error && <div className="mt-6"><SectionError message="콘텐츠 통계를 불러오지 못했습니다." onRetry={content.retry} /></div>}
            {!content.data && !content.error && (
                <div className="mt-6" aria-busy="true">
                    <ContentKpiSkeleton />
                    <FlowSkeleton className="mt-10" />
                </div>
            )}
            {data && (
                <Kept busy={content.busy} className="mt-6">
                    <section aria-labelledby="admin-content-kpis">
                        <h2 id="admin-content-kpis" className="sr-only">이 기간 지표</h2>
                        <ContentKpis data={data} />
                    </section>
                    <section aria-labelledby="admin-content-reviews" className="mt-10">
                        <SectionTitle id="admin-content-reviews">리뷰</SectionTitle>
                        <div className="mt-3 grid gap-3 xl:grid-cols-3">
                            <RatingTrendCard data={data} className="xl:col-span-2" />
                            <ReviewFlowCard flow={data.reviewFlow} />
                        </div>
                    </section>
                    <section aria-labelledby="admin-content-reactions" className="mt-10">
                        <SectionTitle id="admin-content-reactions">반응</SectionTitle>
                        <LikesCard data={data} className="mt-3" />
                    </section>
                </Kept>
            )}
        </div>
    )
}
