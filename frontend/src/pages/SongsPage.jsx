import { useState, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronRight, Clock, Disc3, Users, X } from 'lucide-react'
import api from '../api/axios'
import GenreBrowser from '../components/song/GenreBrowser'
import { artistSubjectPath } from '../utils/reviewSubject'
import { addRecentSearch, readRecentSearches, removeRecentSearch } from '../utils/recentSearches'
import { Avatar, Button, Card, CoverCard, EmptyState, ErrorNotice, SearchInput, Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { withObjectParticle } from '../utils/korean'
import { logError } from '../utils/logError'
import { isCanceled } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'

const TYPE_ITEMS = [
    { key: 'song', label: '곡' },
    { key: 'album', label: '앨범' },
    { key: 'artist', label: '아티스트' },
    { key: 'genre', label: '장르' },
]
const VALID_TYPES = new Set(TYPE_ITEMS.map((item) => item.key))
const SEARCH_META = {
    song: { placeholder: '곡 제목 또는 아티스트를 입력하세요', label: '곡 제목 또는 아티스트 검색', unit: '곡' },
    album: { placeholder: '앨범 제목 또는 아티스트를 입력하세요', label: '앨범 제목 또는 아티스트 검색', unit: '개' },
    artist: { placeholder: '아티스트 이름을 입력하세요', label: '아티스트 검색', unit: '명' },
}
const PAGE_SIZE = 24
const NO_RESULTS = []
const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6'
const POPULAR_ALBUM_COUNT = 6

const toSearchTrack = (track) => {
    const year = track.releaseDate ? track.releaseDate.slice(0, 4) : null
    const meta = [year, track.primaryGenreName].filter(Boolean).join(' · ')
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
    const meta = [year, album.primaryGenreName].filter(Boolean).join(' · ')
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

const toRecentSong = (song) => ({
    key: song.id,
    to: `/songs/${song.itunesTrackId || song.id}`,
    cover: song.imageUrl?.replace('100x100', '300x300'),
    title: song.title,
    artist: song.artist,
    artistTo: artistSubjectPath(song.artist, song.itunesArtistId),
    averageRating: song.averageRating,
    reviewCount: song.reviewCount ?? 0,
})

function SkeletonGrid({ count }) {
    return (
        <div className={GRID} aria-busy="true">
            {Array.from({ length: count }).map((_, index) => (
                <div key={index}>
                    <Skeleton className="aspect-square" height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
                    <Skeleton width="80%" className="mt-2" />
                    <Skeleton width="50%" />
                </div>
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
    const [recent, setRecent] = useState([])
    const [recentState, setRecentState] = useState('loading')
    const [recentRetryKey, setRecentRetryKey] = useState(0)
    const [popularAlbums, setPopularAlbums] = useState({ state: 'loading', items: [] })
    const [popularRetryKey, setPopularRetryKey] = useState(0)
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

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller

        const loadRecent = async () => {
            try {
                const response = await api.get('/api/songs?hasReviews=true&size=12&sort=id,desc', { signal })
                if (signal.aborted) return
                setRecent(response.data.content || response.data)
                setRecentState('ready')
            } catch (recentError) {
                if (isCanceled(recentError, signal)) return
                logError('Failed to fetch recent songs', recentError)
                setRecentState('error')
            }
        }

        loadRecent()
        return () => controller.abort()
    }, [recentRetryKey])

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller

        const loadPopularAlbums = async () => {
            try {
                const response = await api.get('/api/albums/popular', { params: { limit: POPULAR_ALBUM_COUNT }, signal })
                if (!signal.aborted) setPopularAlbums({ state: 'ready', items: response.data })
            } catch (popularError) {
                if (isCanceled(popularError, signal)) return
                logError('Failed to fetch popular albums', popularError)
                setPopularAlbums({ state: 'error', items: [] })
            }
        }

        loadPopularAlbums()
        return () => controller.abort()
    }, [popularRetryKey])

    // 결과가 올 때마다 저장하면 입력 중간의 글자까지 남으므로 직접 제출·선택한 검색어만 기록
    const rememberQuery = (term) => setRecents(addRecentSearch(term))

    const retrySearch = () => {
        setResultState((prev) => ({ ...prev, key: '' }))
        setSearchRetryKey((key) => key + 1)
    }
    const retryRecent = () => {
        setRecentState('loading')
        setRecentRetryKey((key) => key + 1)
    }
    const retryPopular = () => {
        setPopularAlbums({ state: 'loading', items: [] })
        setPopularRetryKey((key) => key + 1)
    }

    const updateParams = (nextQuery, nextType) => {
        const params = {}
        if (nextType !== 'genre' && nextQuery.trim()) params.q = nextQuery.trim()
        if (nextType !== 'song') params.type = nextType
        setSearchParams(params, { replace: true })
    }

    const handleGenreSelect = (nextGenre) => {
        const params = { type: 'genre' }
        if (nextGenre) params.genre = nextGenre
        setSearchParams(params, { replace: true })
    }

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
        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-4 md:px-6 md:pb-16 md:pt-8">
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-headline font-bold leading-tight text-mb-text sm:text-display-sm">음악 찾기</h1>
                <Link
                    to="/members"
                    className="mb-more inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-mb-text-2 hover:text-mb-accent-text"
                >
                    <Users className="h-4 w-4" aria-hidden="true" />
                    회원 찾기
                    <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                </Link>
            </div>

            {/* 모바일은 상단 음악 메뉴가 없어 찾기 탭이 디깅의 입구. 카드 전체가 링크 */}
            <Link
                to="/dig"
                className="mt-3 flex min-h-[52px] items-center gap-3 rounded-lg border border-mb-border/80 bg-mb-surface px-3.5 py-2.5 text-body font-medium text-mb-text hover:bg-mb-surface-2 md:hidden"
            >
                <Disc3 className="h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                <span className="min-w-0 flex-1">30초 미리듣기로 새 곡을 디깅해 보세요</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
            </Link>

            <Tabs className="mt-4" label="검색 대상" idBase="song-search" value={type} onChange={handleTypeChange} items={TYPE_ITEMS} />

            {type !== 'genre' && (
                <>
                    <SearchInput
                        size="lg"
                        value={query}
                        onChange={(next) => updateParams(next, type)}
                        onSubmit={rememberQuery}
                        placeholder={meta.placeholder}
                        label={meta.label}
                        formLabel="음악 검색"
                        className="mt-4"
                    />
                    {!hasQuery && recents.length > 0 && (
                        <div role="group" aria-labelledby="songs-recent-label" className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2.5">
                            <span id="songs-recent-label" className="inline-flex items-center gap-1 text-sm text-mb-text-2">
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                최근 검색
                            </span>
                            {recents.map((term) => (
                                <span
                                    key={term}
                                    className="inline-flex items-center rounded-full border border-mb-border/80 bg-mb-surface text-sm text-mb-text-2"
                                >
                                    <button
                                        type="button"
                                        onClick={() => handlePickRecent(term)}
                                        className="relative h-8 rounded-l-full pl-3 pr-1.5 font-medium before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"
                                    >
                                        {term}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveRecent(term)}
                                        aria-label={`${term} 최근 검색에서 지우기`}
                                        className="relative flex h-8 w-8 items-center justify-center rounded-r-full before:absolute before:-inset-y-1.5 before:-inset-x-1 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"
                                    >
                                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </>
            )}

            <p className="sr-only" role="status">
                {loading ? '검색 중입니다' : hasQuery && !error ? `검색 결과 ${total}건` : ''}
            </p>

            <div key={type} {...tabPanelProps('song-search', type)} className="mb-tab-panel mt-6">
                {type === 'genre' ? (
                    <GenreBrowser selected={genre} onSelect={handleGenreSelect} />
                ) : !hasQuery && type === 'artist' ? (
                    <EmptyState title="아티스트 이름을 검색해 보세요" description="검색창에 이름을 입력하면 결과가 여기에 나타납니다." />
                ) : !hasQuery && type === 'album' ? (
                    <section aria-labelledby="popular-albums-heading">
                        <h2 id="popular-albums-heading" className="mb-3 text-xl font-semibold">인기 앨범</h2>
                        {popularAlbums.state === 'loading' && <SkeletonGrid count={6} />}
                        {popularAlbums.state === 'error' && (
                            <div className="flex items-center gap-2">
                                <ErrorNotice>인기 앨범을 불러오지 못했습니다.</ErrorNotice>
                                <Button variant="ghost" className="h-11 px-3" onClick={retryPopular}>다시 시도</Button>
                            </div>
                        )}
                        {popularAlbums.state === 'ready' && popularAlbums.items.length === 0 && (
                            <EmptyState title="앨범 이름을 검색해 보세요" description="검색창에 앨범이나 아티스트 이름을 입력하면 결과가 여기에 나타납니다." />
                        )}
                        {popularAlbums.state === 'ready' && popularAlbums.items.length > 0 && (
                            <div className={GRID}>
                                {popularAlbums.items.map((album) => (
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
                                ))}
                            </div>
                        )}
                    </section>
                ) : !hasQuery ? (
                    <>
                        {popularAlbums.state === 'loading' && (
                            <section className="mb-8" aria-label="인기 앨범"><SkeletonGrid count={6} /></section>
                        )}
                        {popularAlbums.state === 'ready' && popularAlbums.items.length > 0 && (
                            <section className="mb-8" aria-labelledby="popular-albums-heading">
                                <h2 id="popular-albums-heading" className="mb-3 text-xl font-semibold">인기 앨범</h2>
                                <div className={GRID}>
                                    {popularAlbums.items.map((album) => (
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
                                    ))}
                                </div>
                            </section>
                        )}
                        <section>
                            <h2 className="mb-3 text-xl font-semibold">최근 평가된 곡</h2>
                            {recentState === 'loading' && <SkeletonGrid count={6} />}
                            {recentState === 'error' && (
                                <div className="flex items-center gap-2">
                                    <ErrorNotice>최근 평가된 곡을 불러오지 못했습니다.</ErrorNotice>
                                    <Button variant="ghost" className="h-11 px-3" onClick={retryRecent}>다시 시도</Button>
                                </div>
                            )}
                            {recentState === 'ready' && recent.length === 0 && (
                                <EmptyState title="아직 평가된 곡이 없습니다" description="곡을 검색해 첫 리뷰를 남겨 보세요." />
                            )}
                            {recentState === 'ready' && recent.length > 0 && (
                                <div className={GRID}>
                                    {recent.map((song) => {
                                        const { key, ...item } = toRecentSong(song)
                                        return <CoverCard key={key} {...item} />
                                    })}
                                </div>
                            )}
                        </section>
                    </>
                ) : loading ? (
                    <SkeletonGrid count={12} />
                ) : error ? (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>검색하지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={retrySearch}>다시 시도</Button>
                    </div>
                ) : total === 0 ? (
                    <EmptyState
                        title="검색 결과가 없습니다"
                        description={`‘${query}’에 맞는 ${withObjectParticle(type === 'artist' ? '아티스트' : type === 'album' ? '앨범' : '곡')} 찾지 못했습니다. 철자를 확인해 보세요.`}
                    />
                ) : type === 'artist' ? (
                    <Card padded={false} className="divide-y divide-mb-border overflow-hidden" onClick={handleResultClick}>
                        {artists.map((name) => (
                            <Link key={name} to={`/artists/${encodeURIComponent(name)}`} className="flex min-h-14 items-center gap-3 px-4 hover:bg-mb-surface-2">
                                <Avatar name={name} size={40} />
                                <span className="font-semibold text-mb-text">{name}</span>
                            </Link>
                        ))}
                    </Card>
                ) : (
                    <>
                        <p className="mb-3 text-sm text-mb-text-2">검색 결과 {results.length}{meta.unit}</p>
                        <div className={GRID} onClick={handleResultClick}>
                            {visibleItems.map((entry) => {
                                const { key, ...item } = type === 'album' ? toSearchAlbum(entry) : toSearchTrack(entry)
                                return <CoverCard key={key} {...item} />
                            })}
                        </div>
                        {results.length > visibleLimit && (
                            <div className="mt-6 flex justify-center">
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
