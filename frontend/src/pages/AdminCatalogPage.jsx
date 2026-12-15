import { useState } from 'react'
import { SegmentedControl } from '../components/ui'
import { AlbumAdditionsCard, CatalogStatusCard, ChartFreshnessCard, ConcertFunnelCard } from '../components/admin/catalog/CatalogSections'
import { FlowSkeleton, Kept, SectionError, SectionTitle } from '../components/admin/AdminSection'
import AdminPageHead from '../components/admin/AdminPageHead'
import { adminStatsUrl } from '../api/admin'
import { useRetainedData } from '../hooks/useRetainedData'
import useAdminRange from '../hooks/useAdminRange'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { RANGE_OPTIONS } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

// 상태 수는 지금 시점이고 기간은 앨범 추가에만 걸림
export default function AdminCatalogPage() {
    useDocumentTitle('카탈로그 통계')
    const [range, changeRange] = useAdminRange()
    const catalog = useRetainedData(adminStatsUrl('catalog', { range }), 'Failed to fetch admin catalog stats')
    // 수집 경과 시간은 화면을 연 때 기준(캐시된 응답이라도 지금 시각으로 셈)
    const [now] = useState(() => Date.now())

    if (catalog.forbidden) return <NotFoundPage />

    const data = catalog.data && !catalog.error ? catalog.data : null

    return (
        <div className="pt-6">
            <AdminPageHead title="카탈로그" generatedAt={data?.generatedAt} />

            {catalog.error && <div className="mt-6"><SectionError message="카탈로그 통계를 불러오지 못했습니다." onRetry={catalog.retry} /></div>}
            {!catalog.data && !catalog.error && (
                <div className="mt-6" aria-busy="true">
                    <FlowSkeleton />
                    <FlowSkeleton className="mt-10" />
                </div>
            )}
            {data && (
                <div className="mt-6">
                    <section aria-labelledby="admin-catalog-music">
                        <SectionTitle id="admin-catalog-music">곡·앨범</SectionTitle>
                        <div className="mt-3 grid gap-3 xl:grid-cols-3">
                            <CatalogStatusCard data={data} />
                            {/* 기간은 앨범 추가에만 걸리므로 바꾸는 동안 이 카드만 흐림 */}
                            <Kept busy={catalog.busy} className="min-w-0 xl:col-span-2 [&>*]:h-full">
                                <AlbumAdditionsCard
                                    data={data}
                                    action={<SegmentedControl label="앨범 추가 기간" items={RANGE_OPTIONS} value={range} onChange={changeRange} />}
                                />
                            </Kept>
                        </div>
                    </section>
                    <section aria-labelledby="admin-catalog-sync" className="mt-10">
                        <SectionTitle id="admin-catalog-sync">수집·연결</SectionTitle>
                        <div className="mt-3 grid gap-3 xl:grid-cols-2">
                            <ChartFreshnessCard fetches={data.chartFetches} now={now} />
                            <ConcertFunnelCard concerts={data.concerts} />
                        </div>
                    </section>
                </div>
            )}
        </div>
    )
}
