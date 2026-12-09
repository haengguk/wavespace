import { useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import ConcertCard from '../components/concert/ConcertCard'
import ConcertFilters from '../components/concert/ConcertFilters'
import { KopisCredit } from '../components/concert/SourceCredit'
import { Button, EmptyState, ErrorNotice, Pagination, Skeleton, Tabs, tabPanelProps } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { useKeptResult } from '../hooks/useKeptResult'
import { PERIODS, STATUS_TABS, periodRange } from '../utils/concert'

const PAGE_SIZE = 20
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'

const EMPTY_COPY = {
    upcoming: { title: '예정된 공연이 없습니다', description: '공연 정보는 매일 새벽 공연예술통합전산망(KOPIS)에서 새로 불러옵니다.' },
    ongoing: { title: '지금 열리고 있는 공연이 없습니다', description: '다가오는 공연 탭에서 곧 열릴 공연을 확인해 보세요.' },
    past: { title: '최근 90일 동안 끝난 공연이 없습니다', description: '지난 공연은 끝난 날부터 90일 안의 것만 보여 줍니다.' },
}

function readFilters(searchParams) {
    const statusKey = searchParams.get('status')
    const periodKey = searchParams.get('period')
    const page = Number(searchParams.get('page'))
    return {
        status: STATUS_TABS.some((tab) => tab.key === statusKey) ? statusKey : 'upcoming',
        period: PERIODS.some((period) => period.key === periodKey) ? periodKey : 'all',
        area: searchParams.get('area') || '',
        q: (searchParams.get('q') || '').slice(0, 50),
        page: Number.isInteger(page) && page > 1 ? page : 1,
    }
}

// 기본값은 주소에서 빼서 '/concerts'가 첫 화면 그대로 남음
function writeFilters(filters) {
    const params = {}
    if (filters.status !== 'upcoming') params.status = filters.status
    if (filters.period !== 'all') params.period = filters.period
    if (filters.area) params.area = filters.area
    if (filters.q) params.q = filters.q
    if (filters.page > 1) params.page = String(filters.page)
    return params
}

function apiUrl(filters) {
    const params = new URLSearchParams({
        status: STATUS_TABS.find((tab) => tab.key === filters.status).api,
        page: String(filters.page - 1),
        size: String(PAGE_SIZE),
    })
    const range = periodRange(filters.period)
    if (range) {
        params.set('from', range.from)
        params.set('to', range.to)
    }
    if (filters.area) params.set('area', filters.area)
    if (filters.q) params.set('q', filters.q)
    return `/api/concerts?${params}`
}

function PosterSkeletons() {
    return (
        <div className={GRID} aria-hidden="true">
            {Array.from({ length: 10 }, (_, index) => (
                <div key={index}>
                    <Skeleton className="aspect-[3/4]" borderRadius={4} />
                    <Skeleton height={20} width="90%" className="mt-2" />
                    <Skeleton height={16} width="60%" />
                </div>
            ))}
        </div>
    )
}

export default function ConcertsPage() {
    useDocumentTitle('공연')
    const [searchParams, setSearchParams] = useSearchParams()
    const filters = readFilters(searchParams)
    const url = apiUrl(filters)
    const concerts = useKeptResult(url, '공연 목록을 불러오지 못했습니다.')
    const resultsRef = useRef(null)
    const filtered = filters.period !== 'all' || Boolean(filters.area) || Boolean(filters.q)

    const update = (patch) => setSearchParams(writeFilters({ ...filters, page: 1, ...patch }), { replace: true })
    const resetFilters = () => update({ period: 'all', area: '', q: '' })

    const changePage = (page) => {
        setSearchParams(writeFilters({ ...filters, page }))
        const top = resultsRef.current?.getBoundingClientRect().top
        if (top !== undefined && top < 0) window.scrollTo({ top: window.scrollY + top - 96 })
    }

    const data = concerts.data
    const firstLoad = !data && !concerts.error
    const items = data?.items ?? []
    const totalPages = data?.totalPages ?? 0
    const hasResults = items.length > 0 && !concerts.error
    const enter = concerts.changed ? 'mb-rise' : 'mb-fade-in'

    return (
        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-4 md:px-6 md:pb-16 md:pt-8">
            <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display-sm">공연</h1>
            <p className="mt-1 text-mb-text-2">공연예술통합전산망(KOPIS)에 등록된 국내 대중음악 공연입니다.</p>

            <Tabs
                className="mt-4 md:mt-6"
                label="공연 상태"
                idBase="concert-status"
                value={filters.status}
                onChange={(status) => update({ status })}
                items={STATUS_TABS}
            />

            <div {...tabPanelProps('concert-status', filters.status)} className="pt-5">
                {/* 카드 제목(h3)이 h1 바로 아래로 건너뛰지 않도록 고른 탭 이름을 화면 밖 h2로 */}
                <h2 className="sr-only">{STATUS_TABS.find((tab) => tab.key === filters.status).label}</h2>
                {/* 넓은 화면에서는 결과 수와 초기화가 도구 막대 오른쪽 끝 */}
                <div ref={resultsRef} className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
                    <ConcertFilters query={filters.q} period={filters.period} area={filters.area} onChange={update} />

                    <div className="flex min-h-11 shrink-0 items-center justify-between gap-3 lg:justify-end">
                        <p className="text-sm text-mb-text-2" role="status">
                            {hasResults && !concerts.busy ? <>공연 <b className="font-semibold text-mb-text">{data.totalElements.toLocaleString()}</b>개</> : ''}
                        </p>
                        {/* 결과가 없으면 빈 상태 안의 버튼이 같은 일을 하므로 하나만 */}
                        {filtered && hasResults && (
                            <Button variant="ghost" size="sm" onClick={resetFilters}>필터 초기화</Button>
                        )}
                    </div>
                </div>

                <div className="mt-6 lg:mt-4">
                    {concerts.error && (
                        <div className="flex items-center gap-2">
                            <ErrorNotice>공연 목록을 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={concerts.retry}>다시 시도</Button>
                        </div>
                    )}

                    {firstLoad && <PosterSkeletons />}

                    {data && !concerts.error && items.length === 0 && (
                        <EmptyState
                            className={`mb-results ${concerts.busy ? '' : enter}`}
                            {...(filtered
                                ? {
                                    title: '조건에 맞는 공연이 없습니다',
                                    description: '기간이나 지역을 넓히거나 다른 검색어로 찾아보세요.',
                                    actionLabel: '필터 초기화',
                                    onAction: resetFilters,
                                }
                                : EMPTY_COPY[filters.status])}
                        />
                    )}

                    {data && !concerts.error && items.length > 0 && (
                        <div className="mb-results" aria-busy={concerts.busy}>
                            <ul key={concerts.url} className={`${enter} ${GRID}`}>
                                {items.map((concert, index) => (
                                    <li key={concert.kopisId}>
                                        <ConcertCard concert={concert} eager={index < 5} />
                                    </li>
                                ))}
                            </ul>
                            <div className="mt-6 flex justify-center md:mt-10">
                                <Pagination page={filters.page} totalPages={totalPages} onChange={changePage} label="공연 목록 페이지" />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <KopisCredit className="mt-12" />
        </div>
    )
}
