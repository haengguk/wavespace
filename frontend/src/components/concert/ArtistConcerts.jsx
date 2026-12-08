import { useCallback, useEffect, useState } from 'react'
import api from '../../api/axios'
import { logError } from '../../utils/logError'
import { Button, EmptyState, ErrorNotice, Skeleton } from '../ui'
import ConcertCard from './ConcertCard'
import SetlistRow from './SetlistRow'
import { KopisCredit, SetlistFmCredit } from './SourceCredit'

const GRID = 'grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4'

// setlist.fm은 한 번에 20개. 더 보기로 받은 페이지는 묶음째 이어 붙임
function useArtistSetlists(artistName, artistId) {
    const [result, setResult] = useState({ status: 'loading', groups: [], page: 0, meta: null })

    const fetchPage = useCallback((page) => {
        return api.get(`/api/artists/${encodeURIComponent(artistName)}/setlists`, {
            params: { page, ...(artistId ? { artistId } : {}) },
        })
            .then((response) => {
                const { setlists, ...meta } = response.data
                setResult((prev) => ({
                    status: 'ready',
                    groups: page === 1 ? [setlists] : [...prev.groups, setlists],
                    page,
                    meta,
                }))
            })
            .catch((error) => {
                logError('세트리스트를 불러오지 못했습니다.', error)
                setResult((prev) => ({ ...prev, status: 'error' }))
            })
    }, [artistName, artistId])

    // 첫 페이지는 처음 상태가 이미 loading이라 바로 요청만
    useEffect(() => {
        fetchPage(1)
    }, [fetchPage])

    const load = (page) => {
        setResult((prev) => ({ ...prev, status: 'loading' }))
        fetchPage(page)
    }

    return {
        ...result,
        loadMore: () => load(result.page + 1),
        retry: () => load(result.page === 0 ? 1 : result.page + 1),
    }
}

function UpcomingConcerts({ concerts }) {
    return (
        <section aria-labelledby="artist-upcoming-heading">
            <h2 id="artist-upcoming-heading" className="mb-3 text-xl font-semibold text-mb-text">다가오는 공연</h2>

            {concerts.state === 'loading' && (
                <div className={GRID} aria-busy="true">
                    {Array.from({ length: 4 }, (_, index) => (
                        <div key={index}>
                            <Skeleton className="aspect-[3/4]" borderRadius={4} />
                            <Skeleton height={20} width="85%" className="mt-2" />
                        </div>
                    ))}
                </div>
            )}

            {concerts.state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>공연 정보를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={concerts.retry}>다시 시도</Button>
                </div>
            )}

            {concerts.state === 'ready' && concerts.items.length === 0 && (
                <EmptyState
                    title="예정된 공연이 없습니다"
                    description="KOPIS에 등록된 국내 공연 중 이 아티스트와 확실히 연결된 것만 보여 줍니다."
                    actionLabel="공연 둘러보기"
                    actionTo="/concerts"
                />
            )}

            {concerts.state === 'ready' && concerts.items.length > 0 && (
                <>
                    <ul className={`mb-fade-in ${GRID}`}>
                        {concerts.items.map((concert) => (
                            <li key={concert.kopisId}>
                                <ConcertCard concert={concert} showArtists={false} />
                            </li>
                        ))}
                    </ul>
                    <KopisCredit className="mt-6" />
                </>
            )}
        </section>
    )
}

function PastSetlists({ artistName, artistId }) {
    const setlists = useArtistSetlists(artistName, artistId)
    const meta = setlists.meta
    const firstLoad = setlists.page === 0

    // 키가 없거나 MusicBrainz ID를 모르는 아티스트는 구역 자체를 숨김. 이름으로 찾지 않는 것은 서버 규칙
    if (meta && (!meta.enabled || !meta.linked)) return null

    const hasMore = meta && setlists.page < meta.totalPages

    return (
        <section aria-labelledby="artist-setlists-heading">
            <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 id="artist-setlists-heading" className="text-xl font-semibold text-mb-text">지난 세트리스트</h2>
                {meta?.total > 0 && <p className="text-sm text-mb-text-2">총 {meta.total.toLocaleString()}개</p>}
            </div>

            {firstLoad && setlists.status === 'loading' && (
                <div className="space-y-px overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface p-4" aria-busy="true">
                    <Skeleton height={20} width="45%" />
                    <Skeleton height={16} width="70%" className="mt-2" />
                </div>
            )}

            {meta && meta.total === 0 && (
                <p className="rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-5 text-sm text-mb-text-2">setlist.fm에 등록된 세트리스트가 아직 없습니다.</p>
            )}

            {setlists.groups.some((group) => group.length > 0) && (
                <div className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                    {setlists.groups.map((group, index) => (
                        <ul key={index} className={`divide-y divide-mb-border ${index === 0 ? 'mb-fade-in' : 'mb-rise'}`}>
                            {group.map((setlist) => <SetlistRow key={setlist.id} setlist={setlist} />)}
                        </ul>
                    ))}
                </div>
            )}

            {setlists.status === 'error' && (
                <div className={`flex items-center gap-2 ${firstLoad ? '' : 'mt-4 justify-center'}`}>
                    <ErrorNotice>{firstLoad ? '세트리스트를 불러오지 못했습니다.' : '세트리스트를 더 불러오지 못했습니다.'}</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={setlists.retry}>다시 시도</Button>
                </div>
            )}

            {hasMore && setlists.status !== 'error' && (
                <div className="mt-6 flex justify-center">
                    <Button variant="secondary" loading={setlists.status === 'loading'} onClick={setlists.loadMore}>
                        {setlists.status === 'loading' ? '불러오는 중' : '더 보기'}
                    </Button>
                </div>
            )}

            {meta?.artistUrl && (
                <SetlistFmCredit url={meta.artistUrl} label={`${artistName} setlists on setlist.fm`} className="mt-4" />
            )}
        </section>
    )
}

export default function ArtistConcerts({ artistName, artistId, concerts }) {
    return (
        <div className="space-y-12">
            <UpcomingConcerts concerts={concerts} />
            <PastSetlists artistName={artistName} artistId={artistId} />
        </div>
    )
}
