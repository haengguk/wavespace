import { useSearchParams } from 'react-router-dom'
import { SegmentedControl } from '../components/ui'
import { ContentKpiSkeleton, ContentKpis, LikesCard, RatingTrendCard, ReviewFlowCard } from '../components/admin/content/ContentSections'
import { FlowSkeleton, Kept, SectionError, SectionTitle } from '../components/admin/overview/OverviewSections'
import { adminStatsUrl } from '../api/admin'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { DEFAULT_RANGE, RANGE_OPTIONS, formatMonthDayTime, parseRange } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

// 응답 하나로 그리는 화면. 기간을 바꾸는 동안 이전 값은 자리를 지킨 채 흐림
export default function AdminContentPage() {
    useDocumentTitle('콘텐츠 통계')
    const [params, setParams] = useSearchParams()
    const range = parseRange(params.get('range'))
    const content = useRetainedData(adminStatsUrl('content', { range }), 'Failed to fetch admin content stats')

    if (content.forbidden) return <NotFoundPage />

    const changeRange = (next) => {
        const nextParams = new URLSearchParams(params)
        if (next === DEFAULT_RANGE) nextParams.delete('range')
        else nextParams.set('range', next)
        setParams(nextParams)
    }
    const data = content.data && !content.error ? content.data : null

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div>
                    <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">콘텐츠</h1>
                    <p className="mt-1 min-h-5 text-sm tabular-nums text-mb-text-2">
                        {content.data && `${formatMonthDayTime(content.data.generatedAt)} 기준`}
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
