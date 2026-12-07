import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, Search } from 'lucide-react'
import { adminArtistsUrl } from '../api/admin'
import { Button, EmptyState, ErrorNotice, Pagination, Skeleton } from '../components/ui'
import { useRetainedData } from '../hooks/useRetainedData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { photoStateLabel } from '../components/admin/artistMediaLabels'
import { formatCount } from '../utils/adminStats'
import NotFoundPage from './NotFoundPage'

const PAGE_SIZE = 20
const MAX_QUERY = 100

function ArtistSearch({ value, onChange }) {
    const [input, setInput] = useState(value)
    const [syncedValue, setSyncedValue] = useState(value)
    const timerRef = useRef(null)

    // 뒤로 가기처럼 주소가 바뀌면 입력칸도 맞춤
    if (value !== syncedValue) {
        setSyncedValue(value)
        setInput(value)
    }

    useEffect(() => () => clearTimeout(timerRef.current), [])

    return (
        <form
            role="search"
            aria-label="아티스트 검색"
            onSubmit={(event) => {
                event.preventDefault()
                clearTimeout(timerRef.current)
                onChange(input.trim())
            }}
            className="relative min-w-0 flex-1 md:max-w-md"
        >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mb-text-2" aria-hidden="true" />
            <input
                type="search"
                value={input}
                maxLength={MAX_QUERY}
                onChange={(event) => {
                    const next = event.target.value
                    setInput(next)
                    clearTimeout(timerRef.current)
                    timerRef.current = setTimeout(() => onChange(next.trim()), 400)
                }}
                placeholder="아티스트 이름"
                aria-label="이름으로 아티스트 검색"
                autoComplete="off"
                spellCheck={false}
                className="h-11 w-full rounded-lg bg-mb-surface pl-9 pr-3 text-base text-mb-text placeholder:text-mb-text-2 md:text-body"
            />
        </form>
    )
}

function ArtistRow({ artist }) {
    return (
        <li>
            <Link
                to={`/admin/artists/${artist.id}`}
                className="group flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] md:px-5"
            >
                <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-mb-text">{artist.name}</span>
                    <span className="mt-0.5 block text-sm text-mb-text-2">
                        사진 {photoStateLabel(artist.imageStatus, artist.imageSource)}
                        {' · '}배경 {photoStateLabel(artist.bannerStatus, artist.bannerSource)}
                        {' · '}Fanart.tv {artist.fanartStatus === 'FOUND' ? '있음' : artist.hasMusicbrainzId ? '없음' : 'MBID 없음'}
                    </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-mb-text-2 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
        </li>
    )
}

// 아티스트 사진·배경을 직접 지정할 아티스트를 찾는 목록. 검색어는 주소에 둬서 상세에서 돌아와도 유지
export default function AdminArtistsPage() {
    useDocumentTitle('아티스트 관리')
    const [searchParams, setSearchParams] = useSearchParams()
    const q = searchParams.get('q') ?? ''
    const page = Math.max(1, Number(searchParams.get('page')) || 1)
    const artists = useRetainedData(adminArtistsUrl({ q, page: page - 1, size: PAGE_SIZE }), 'Failed to fetch admin artists')

    if (artists.forbidden) return <NotFoundPage />

    const update = (next) => {
        const params = new URLSearchParams()
        if (next.q) params.set('q', next.q)
        if (next.page > 1) params.set('page', String(next.page))
        setSearchParams(params, { replace: next.page === 1 })
    }
    const data = artists.data
    const items = data?.items ?? []

    return (
        <div className="pt-6">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display">아티스트</h1>
                <p className="pb-1 text-sm tabular-nums text-mb-text-2" role="status">
                    {data && !artists.error && !artists.busy ? `${q ? '' : '전체 '}${formatCount(data.totalElements)}명` : ''}
                </p>
            </div>
            <p className="mt-2 text-body text-mb-text-2">자동으로 고른 사진이 어색하면 위키미디어 공용 파일을 직접 지정합니다.</p>

            <div className="mt-6">
                <ArtistSearch value={q} onChange={(next) => update({ q: next, page: 1 })} />
            </div>

            <div className="mt-4">
                {artists.error && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>아티스트 목록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="px-3" onClick={artists.retry}>다시 시도</Button>
                    </div>
                )}
                {!data && !artists.error && (
                    <div className="overflow-hidden rounded-lg bg-mb-surface" aria-busy="true">
                        {Array.from({ length: 6 }, (_, index) => (
                            <div key={index} className="border-b border-mb-border px-4 py-3 last:border-b-0 md:px-5">
                                <Skeleton height={18} width="35%" />
                                <Skeleton height={14} width="55%" className="mt-1.5" />
                            </div>
                        ))}
                    </div>
                )}
                {data && !artists.error && items.length === 0 && (
                    <div className="mb-results" aria-busy={artists.busy}>
                        <EmptyState
                            title={q ? `'${q}'에 맞는 아티스트가 없습니다` : '등록된 아티스트가 없습니다'}
                            description={q ? '등록된 아티스트만 찾습니다. 아티스트 화면을 한 번 열면 등록됩니다.' : undefined}
                        />
                    </div>
                )}
                {data && !artists.error && items.length > 0 && (
                    <div className="mb-results" aria-busy={artists.busy}>
                        <ul className="divide-y divide-mb-border overflow-hidden rounded-lg bg-mb-surface">
                            {items.map((artist) => <ArtistRow key={artist.id} artist={artist} />)}
                        </ul>
                        {data.totalPages > 1 && (
                            <div className="mt-6 flex justify-center">
                                <Pagination page={page} totalPages={data.totalPages} onChange={(next) => update({ q, page: next })} label="아티스트 목록 페이지" />
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
