import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SegmentedControl } from '../components/ui'
import { AlbumAdditionsCard, CatalogStatusCard, ChartFreshnessCard, ConcertFunnelCard } from '../components/admin/catalog/CatalogSections'
import { FlowSkeleton, Kept, SectionError, SectionTitle } from '../components/admin/overview/OverviewSections'
import { adminStatsUrl } from '../api/admin'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { DEFAULT_RANGE, RANGE_OPTIONS, formatMonthDayTime, parseRange } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

// 상태 수는 지금 시점이고 기간은 앨범 추가에만 걸림
export default function AdminCatalogPage() {
    useDocumentTitle('카탈로그 통계')
    const [params, setParams] = useSearchParams()
    const range = parseRange(params.get('range'))
    const catalog = useRetainedData(adminStatsUrl('catalog', { range }), 'Failed to fetch admin catalog stats')
    // 수집 경과 시간은 화면을 연 때 기준(캐시된 응답이라도 지금 시각으로 셈)
    const [now] = useState(() => Date.now())

    if (catalog.forbidden) return <NotFoundPage />

    const changeRange = (next) => {
        const nextParams = new URLSearchParams(params)
        if (next === DEFAULT_RANGE) nextParams.delete('range')
        else nextParams.set('range', next)
        setParams(nextParams)
    }
    const data = catalog.data && !catalog.error ? catalog.data : null

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div>
                    <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">카탈로그</h1>
                    <p className="mt-1 min-h-5 text-sm tabular-nums text-mb-text-2">
                        {catalog.data && `${formatMonthDayTime(catalog.data.generatedAt)} 기준`}
                    </p>
                </div>
                <SegmentedControl
                    label="앨범 추가 기간"
                    items={RANGE_OPTIONS}
                    value={range}
                    onChange={changeRange}
                    className="w-full sm:mt-2 sm:w-auto"
                />
            </div>

            {catalog.error && <div className="mt-6"><SectionError message="카탈로그 통계를 불러오지 못했습니다." onRetry={catalog.retry} /></div>}
            {!catalog.data && !catalog.error && (
                <div className="mt-6" aria-busy="true">
                    <FlowSkeleton />
                    <FlowSkeleton className="mt-10" />
                </div>
            )}
            {data && (
                <Kept busy={catalog.busy} className="mt-6">
                    <section aria-labelledby="admin-catalog-music">
                        <SectionTitle id="admin-catalog-music">곡·앨범</SectionTitle>
                        <div className="mt-3 grid gap-3 xl:grid-cols-3">
                            <CatalogStatusCard data={data} />
                            <AlbumAdditionsCard data={data} className="xl:col-span-2" />
                        </div>
                    </section>
                    <section aria-labelledby="admin-catalog-sync" className="mt-10">
                        <SectionTitle id="admin-catalog-sync">수집·연결</SectionTitle>
                        <div className="mt-3 grid gap-3 xl:grid-cols-2">
                            <ChartFreshnessCard fetches={data.chartFetches} now={now} />
                            <ConcertFunnelCard concerts={data.concerts} />
                        </div>
                    </section>
                </Kept>
            )}
        </div>
    )
}
