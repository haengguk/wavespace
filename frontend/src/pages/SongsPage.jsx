import { useState, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, Clock, Disc3, Users, X } from 'lucide-react'
import api from '../api/axios'
import GenreBrowser from '../components/song/GenreBrowser'
import { genreLabel } from '../utils/genreLabel'
import { artistSubjectPath } from '../utils/reviewSubject'
import { addRecentSearch, readRecentSearches, removeRecentSearch } from '../utils/recentSearches'
import { Avatar, Button, CoverCard, CoverGrid, CoverGridSkeleton, EmptyState, ErrorNotice, PageHead, SearchInput, SectionHeader, Shelf, ShelfSkeleton, SubjectArt, Tabs, tabPanelProps } from '../components/ui'
import { chipClass } from '../components/ui/chipClass'
import { ROW_LINE, ROW_LINK } from '../components/ui/rowClass'
import { withObjectParticle } from '../utils/korean'
import { logError } from '../utils/logError'
import { isCanceled, useApiData } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'

const TYPE_ITEMS = [
    { key: 'song', label: '곡' },
    { key: 'album', label: '앨범' },
    { key: 'artist', label: '아티스트' },
    { key: 'genre', label: '장르' },
]
const VALID_TYPES = new Set(TYPE_ITEMS.map((item) => item.key))
const SHORTCUTS = [
    { to: '/rankings', label: '순위' },
    { to: '/new-releases', label: '새 앨범' },
    { to: '/lists', label: '리스트' },
    { to: '/concerts', label: '공연' },
]
const SEARCH_META = {
    song: { placeholder: '곡 제목 또는 아티스트를 입력하세요', label: '곡 제목 또는 아티스트 검색', unit: '곡' },
    album: { placeholder: '앨범 제목 또는 아티스트를 입력하세요', label: '앨범 제목 또는 아티스트 검색', unit: '개' },
    artist: { placeholder: '아티스트 이름을 입력하세요', label: '아티스트 검색', unit: '명' },
}
const PAGE_SIZE = 24
const NO_RESULTS = []
const POPULAR_ALBUMS_URL = '/api/albums/popular?limit=6'
const recentUrl = (kind) => `/api/reviews/recent-subjects?type=${kind}&size=12`
// 검색 전 첫 화면. 탭마다 그 종류의 최근 평가를 보임
const RECENT = {
    song: { kind: 'SONG', title: '최근 평가된 곡', error: '최근 평가된 곡을 불러오지 못했습니다.', emptyTitle: '아직 평가된 곡이 없습니다', emptyDescription: '곡을 검색해 첫 리뷰를 남겨 보세요.' },
    album: { kind: 'ALBUM', title: '최근 평가된 앨범', error: '최근 평가된 앨범을 불러오지 못했습니다.', emptyTitle: '아직 평가된 앨범이 없습니다', emptyDescription: '앨범을 검색해 첫 리뷰를 남겨 보세요.' },
    artist: { kind: 'ARTIST', title: '최근 평가된 아티스트', error: '최근 평가된 아티스트를 불러오지 못했습니다.', emptyTitle: '아직 평가된 아티스트가 없습니다', emptyDescription: '아티스트를 검색해 첫 리뷰를 남겨 보세요.' },
}

const toSearchTrack = (track) => {
    const year = track.releaseDate ? track.releaseDate.slice(0, 4) : null
    const meta = [year, genreLabel(track.primaryGenreName)].filter(Boolean).join(' · ')
    return {
        key: track.trackId,
        to: `/songs/${track.itunesTrackId || track.trackId}`,
        state: { track },
        cover: track.artworkUrl100?.replace('100x100', '300x300'),
        title: track.trackName,
        artist: track.artistName,
        artistTo: artistSubjectPath(track.artistName, track.artistId),
        averageRating: track.averageRating,
        reviewCount: track.reviewCount ?? 0,
        meta,
    }
}

const toSearchAlbum = (album) => {
    const year = album.releaseDate ? album.releaseDate.slice(0, 4) : null
    const meta = [year, genreLabel(album.primaryGenreName)].filter(Boolean).join(' · ')
    return {
        key: album.collectionId || album.itunesCollectionId,
        to: `/albums/${album.itunesCollectionId || album.collectionId}`,
        cover: (album.artworkUrl100 || album.imageUrl)?.replace('100x100', '300x300'),
        title: album.collectionName || album.title,
        artist: album.artistName || album.artist,
        artistTo: artistSubjectPath(album.artistName || album.artist, album.artistId),
        averageRating: album.averageRating,
        reviewCount: album.reviewCount ?? 0,
        meta,
    }
}

function recentCard(item) {
    const isArtist = item.type === 'ARTIST'
    return (
        <CoverCard
            key={item.itunesId}
            to={isArtist ? artistSubjectPath(item.title, item.itunesId) : `/${item.type === 'ALBUM' ? 'albums' : 'songs'}/${item.itunesId}`}
            cover={item.imageUrl?.replace('100x100', '300x300')}
            art={isArtist ? <SubjectArt shape="round" name={item.title} photo={item.artistImage} className="w-full" /> : undefined}
            title={item.title}
            artist={item.artist}
            artistTo={item.artist ? artistSubjectPath(item.artist, item.itunesArtistId) : undefined}
            averageRating={item.averageRating}
            reviewCount={item.reviewCount}
        />
    )
}

const popularAlbumCard = (album) => (
    <CoverCard
        key={album.itunesCollectionId}
        to={`/albums/${album.itunesCollectionId}`}
        cover={album.imageUrl?.replace('100x100', '300x300')}
        title={album.title}
        artist={album.artist}
        artistTo={artistSubjectPath(album.artist)}
        averageRating={album.averageRating}
        reviewCount={album.reviewCount}
    />
)

function RetryNotice({ onRetry, children }) {
    return (
        <div className="flex items-center gap-2">
            <ErrorNotice>{children}</ErrorNotice>
            <Button variant="ghost" className="h-11 px-3" onClick={onRetry}>다시 시도</Button>
        </div>
    )
}

function PopularAlbums({ albums }) {
    const items = albums.data ?? []
    // 곁들이는 내용이라 비었거나 실패하면 통째로 숨김
    if (albums.state === 'error' || (albums.state === 'ready' && items.length === 0)) return null
    return (
        <section aria-label="인기 앨범">
            <SectionHeader small title="인기 앨범" />
            {albums.state === 'loading' ? <ShelfSkeleton /> : <Shelf label="인기 앨범">{items.map(popularAlbumCard)}</Shelf>}
        </section>
    )
}

function RecentSubjects({ copy, recent }) {
    const items = recent.data ?? []
    return (
        <section aria-label={copy.title}>
            <SectionHeader small title={copy.title} />
            {recent.state === 'loading' && <CoverGridSkeleton count={6} />}
            {recent.state === 'error' && <RetryNotice onRetry={recent.retry}>{copy.error}</RetryNotice>}
            {recent.state === 'ready' && items.length === 0 && <EmptyState title={copy.emptyTitle} description={copy.emptyDescription} />}
            {items.length > 0 && <CoverGrid>{items.map(recentCard)}</CoverGrid>}
        </section>
    )
}

// 상단 메뉴가 햄버거 안에 접히는 폭의 입구. 검색 중에도 남겨 입력하는 동안 아래 검색칸이 위로 튀지 않음
function MusicShortcuts() {
    return (
        <nav aria-label="음악 바로가기" className="mb-3 flex flex-wrap gap-x-1.5 gap-y-2 lg:hidden">
            {SHORTCUTS.map(({ to, label }) => <Link key={to} to={to} className={chipClass(false)}>{label}</Link>)}
        </nav>
    )
}

function RecentSearches({ terms, onPick, onRemove }) {
    return (
        <div role="group" aria-labelledby="songs-recent-label" className="mt-4 flex flex-wrap items-center gap-2">
            <span id="songs-recent-label" className="mr-1 inline-flex items-center gap-1.5 text-sm text-mb-text-2">
                <Clock className="h-4 w-4" aria-hidden="true" />
                최근 검색
            </span>
            {terms.map((term) => (
                <span key={term} className="inline-flex items-center rounded-full bg-mb-surface-2 text-sm text-mb-text">
                    <button
                        type="button"
                        onClick={() => onPick(term)}
                        className="mb-chip relative h-9 rounded-l-full pl-3.5 pr-1.5 font-semibold before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] hover:bg-mb-surface-3"
                    >
                        {term}
                    </button>
                    <button
                        type="button"
                        onClick={() => onRemove(term)}
                        aria-label={`${term} 최근 검색에서 지우기`}
                        className="mb-chip relative flex h-9 w-9 items-center justify-center rounded-r-full text-mb-text-2 before:absolute before:-inset-1 before:content-[''] hover:bg-mb-surface-3 hover:text-mb-text"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </span>
            ))}
        </div>
    )
}

export default function SongsPage() {
    useDocumentTitle('음악 찾기')
    const [searchParams, setSearchParams] = useSearchParams()
    const query = searchParams.get('q') || ''
    const typeParam = searchParams.get('type')
    const type = VALID_TYPES.has(typeParam) ? typeParam : 'song'
    const genre = searchParams.get('genre') || ''
    const searchKey = `${type}\n${query.trim()}`

    const [resultState, setResultState] = useState({ key: '', results: [], error: false })
    const [searchRetryKey, setSearchRetryKey] = useState(0)
    const [recents, setRecents] = useState(readRecentSearches)
    const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller

        const searchMusic = async () => {
            if (type === 'genre' || !query.trim()) return
            setVisibleLimit(PAGE_SIZE)
            try {
                const response = await api.get(`/api/music/search?term=${encodeURIComponent(query)}&type=${type}`, { signal })
                if (signal.aborted) return
                setResultState({ key: searchKey, results: Array.isArray(response.data) ? response.data : [], error: false })
            } catch (searchError) {
                if (isCanceled(searchError, signal)) return
                logError('Search failed', searchError)
                setResultState({ key: searchKey, results: [], error: true })
            }
        }

        searchMusic()
        return () => controller.abort()
    }, [query, type, searchKey, searchRetryKey])

    const recentCopy = RECENT[type]
    const recent = useApiData(recentCopy ? recentUrl(recentCopy.kind) : null)
    const popularAlbums = useApiData(POPULAR_ALBUMS_URL)

    // 결과가 올 때마다 저장하면 입력 중간의 글자까지 남으므로 직접 제출·선택한 검색어만 기록
    const rememberQuery = (term) => setRecents(addRecentSearch(term))

    const retrySearch = () => {
        setResultState((prev) => ({ ...prev, key: '' }))
        setSearchRetryKey((key) => key + 1)
    }
    const updateParams = (nextQuery, nextType) => {
        const params = {}
        if (nextType !== 'genre' && nextQuery.trim()) params.q = nextQuery.trim()
        if (nextType !== 'song') params.type = nextType
        setSearchParams(params, { replace: true })
    }

    const handleGenreSelect = (nextGenre) => setSearchParams({ type: 'genre', genre: nextGenre }, { replace: true })

    const handleTypeChange = (nextType) => updateParams(query, nextType)
    const handlePickRecent = (term) => {
        rememberQuery(term)
        updateParams(term, type)
    }
    // 결과 카드·아티스트 행 어느 링크를 골라도 지금 검색어를 기록
    const handleResultClick = (event) => {
        if (event.target.closest('a')) rememberQuery(query)
    }
    const handleRemoveRecent = (term) => setRecents(removeRecentSearch(term))

    const hasQuery = type !== 'genre' && Boolean(query.trim())
    const settled = resultState.key === searchKey
    const loading = hasQuery && !settled
    const error = settled && resultState.error
    const results = settled ? resultState.results : NO_RESULTS
    const artists = useMemo(() => {
        const names = new Set()
        results.forEach((track) => { if (track.artistName) names.add(track.artistName) })
        return [...names]
    }, [results])
    const visibleItems = results.slice(0, visibleLimit)
    const total = type === 'artist' ? artists.length : results.length
    const meta = SEARCH_META[type] ?? SEARCH_META.song

    return (
        <div className="mx-auto max-w-[1200px] px-5 pb-8 md:px-10 md:pb-16">
            <PageHead
                title="음악 찾기"
                actions={(
                    <Link
                        to="/members"
                        className="mb-more relative inline-flex items-center gap-1.5 text-title font-medium text-mb-text-2 transition-colors before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:text-mb-text"
                    >
                        <Users className="h-4 w-4" aria-hidden="true" />
                        회원 찾기
                        <ChevronRight className="mb-more-arrow -ml-1 h-4 w-4" aria-hidden="true" />
                    </Link>
                )}
            >
                <MusicShortcuts />
                <div className="flex flex-col gap-3 md:flex-row md:items-center">
                    <Tabs variant="segment" fill="mobile" size="lg" className="shrink-0 md:h-11 md:items-center" label="검색 대상" idBase="song-search" value={type} onChange={handleTypeChange} items={TYPE_ITEMS} />
                    {type !== 'genre' && (
                        <SearchInput
                            value={query}
                            onChange={(next) => updateParams(next, type)}
                            onSubmit={rememberQuery}
                            placeholder={meta.placeholder}
                            label={meta.label}
                            formLabel="음악 검색"
                            className="md:flex-1"
                        />
                    )}
                </div>
                {type !== 'genre' && !hasQuery && recents.length > 0 && (
                    <RecentSearches terms={recents} onPick={handlePickRecent} onRemove={handleRemoveRecent} />
                )}
                {/* 모바일은 상단 음악 메뉴가 없어 음악 탭이 디깅의 입구 */}
                {!hasQuery && (
                    <Link
                        to="/dig"
                        className="mb-more mt-5 flex min-h-[52px] items-center gap-3 border-y border-mb-border py-2.5 text-body font-semibold text-mb-text md:hidden"
                    >
                        <Disc3 className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        <span className="min-w-0 flex-1">30초 미리듣기로 새 곡을 디깅해 보세요</span>
                        <ChevronRight className="mb-more-arrow h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
                    </Link>
                )}
            </PageHead>

            <p className="sr-only" role="status">
                {loading ? '검색 중입니다' : hasQuery && !error ? `검색 결과 ${total}건` : ''}
            </p>

            <div key={type} {...tabPanelProps('song-search', type)} className="mb-tab-panel">
                {type === 'genre' ? (
                    <GenreBrowser selected={genre} onSelect={handleGenreSelect} />
                ) : !hasQuery ? (
                    <div className="space-y-11 pt-2 md:space-y-14 md:pt-3">
                        {type !== 'artist' && <PopularAlbums albums={popularAlbums} />}
                        <RecentSubjects copy={recentCopy} recent={recent} />
                    </div>
                ) : loading ? (
                    <CoverGridSkeleton />
                ) : error ? (
                    <RetryNotice onRetry={retrySearch}>검색하지 못했습니다. 잠시 후 다시 시도해 주세요.</RetryNotice>
                ) : total === 0 ? (
                    <EmptyState
                        title="검색 결과가 없습니다"
                        description={`‘${query}’에 맞는 ${withObjectParticle(type === 'artist' ? '아티스트' : type === 'album' ? '앨범' : '곡')} 찾지 못했습니다. 철자를 확인해 보세요.`}
                    />
                ) : type === 'artist' ? (
                    <ul className="max-w-[760px]" onClick={handleResultClick}>
                        {artists.map((name) => (
                            <li key={name} className={`${ROW_LINE} flex min-h-[68px] items-center gap-3.5`}>
                                <Avatar name={name} size={44} />
                                <Link to={`/artists/${encodeURIComponent(name)}`} className={`min-w-0 truncate font-semibold text-mb-text ${ROW_LINK}`}>{name}</Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <>
                        <p className="mb-4 text-sm text-mb-text-2">검색 결과 {results.length}{meta.unit}</p>
                        <CoverGrid onClick={handleResultClick}>
                            {visibleItems.map((entry) => {
                                const { key, ...item } = type === 'album' ? toSearchAlbum(entry) : toSearchTrack(entry)
                                return <CoverCard key={key} {...item} />
                            })}
                        </CoverGrid>
                        {results.length > visibleLimit && (
                            <div className="mt-10 flex justify-center">
                                <Button variant="secondary" onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}>
                                    더 보기 ({visibleItems.length} / {results.length})
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
