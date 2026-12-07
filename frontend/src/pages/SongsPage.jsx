import { useState, useEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import api from '../api/axios'
import GenreBrowser from '../components/song/GenreBrowser'
import { artistSubjectPath } from '../utils/reviewSubject'
import { Avatar, Button, Card, CoverCard, EmptyState, ErrorNotice, Skeleton, Tabs, tabPanelProps } from '../components/ui'
import { logError } from '../utils/logError'
import useDocumentTitle from '../hooks/useDocumentTitle'

const TYPE_ITEMS = [
    { key: 'song', label: '곡' },
    { key: 'artist', label: '아티스트' },
    { key: 'genre', label: '장르' },
]
const PAGE_SIZE = 24
const NO_RESULTS = []
const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6'
const POPULAR_ALBUM_COUNT = 6

const toSearchTrack = (track) => ({
    key: track.trackId,
    to: `/songs/${track.itunesTrackId || track.trackId}`,
    state: { track },
    cover: track.artworkUrl100?.replace('100x100', '300x300'),
    title: track.trackName,
    artist: track.artistName,
    artistTo: artistSubjectPath(track.artistName, track.artistId),
    averageRating: track.averageRating,
    reviewCount: track.reviewCount ?? 0,
})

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
    const type = typeParam === 'artist' || typeParam === 'genre' ? typeParam : 'song'
    const genre = searchParams.get('genre') || ''
    const searchKey = `${type}
${query.trim()}`

    const [input, setInput] = useState(query)
    const [resultState, setResultState] = useState({ key: '', results: [], error: false })
    const [recent, setRecent] = useState([])
    const [recentState, setRecentState] = useState('loading')
    const [popularAlbums, setPopularAlbums] = useState({ state: 'loading', items: [] })
    const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE)
    const debounceRef = useRef(null)

    // 내비게이션 검색창이나 뒤로 가기로 q가 바뀌면 입력값도 맞춘다.
    const [syncedQuery, setSyncedQuery] = useState(query)
    if (syncedQuery !== query) {
        setSyncedQuery(query)
        // 사용자가 입력 중인 값(끝 공백, 조합 중인 글자)은 덮어쓰지 않는다.
        if (query !== input.trim()) setInput(query)
    }

    useEffect(() => {
        let active = true

        const searchMusic = async () => {
            if (type === 'genre' || !query.trim()) return
            setVisibleLimit(PAGE_SIZE)
            try {
                const response = await api.get(`/api/music/search?term=${encodeURIComponent(query)}&type=${type}`)
                if (active) setResultState({ key: searchKey, results: response.data, error: false })
            } catch (searchError) {
                logError('Search failed', searchError)
                if (active) setResultState({ key: searchKey, results: [], error: true })
            }
        }

        searchMusic()
        return () => { active = false }
    }, [query, type, searchKey])

    // 대기 중인 입력 반영 타이머가 낡은 값으로 주소를 덮어쓰지 않게 한다.
    useEffect(() => () => clearTimeout(debounceRef.current), [query, type])

    useEffect(() => {
        let active = true

        const loadRecent = async () => {
            try {
                const response = await api.get('/api/songs?hasReviews=true&size=12&sort=id,desc')
                if (!active) return
                setRecent(response.data.content || response.data)
                setRecentState('ready')
            } catch (recentError) {
                logError('Failed to fetch recent songs', recentError)
                if (active) setRecentState('error')
            }
        }

        loadRecent()
        return () => { active = false }
    }, [])

    useEffect(() => {
        let active = true

        const loadPopularAlbums = async () => {
            try {
                const response = await api.get('/api/albums/popular', { params: { limit: POPULAR_ALBUM_COUNT } })
                if (active) setPopularAlbums({ state: 'ready', items: response.data })
            } catch (popularError) {
                logError('Failed to fetch popular albums', popularError)
                if (active) setPopularAlbums({ state: 'error', items: [] })
            }
        }

        loadPopularAlbums()
        return () => { active = false }
    }, [])

    const updateParams = (nextQuery, nextType) => {
        const params = {}
        if (nextType !== 'genre' && nextQuery.trim()) params.q = nextQuery.trim()
        if (nextType !== 'song') params.type = nextType
        setSearchParams(params, { replace: true })
    }

    const handleInput = (event) => {
        const value = event.target.value
        setInput(value)
        if (debounceRef.current) clearTimeout(debounceRef.current)
        debounceRef.current = setTimeout(() => updateParams(value, type), 400)
    }

    const handleSubmit = (event) => {
        event.preventDefault()
        if (debounceRef.current) clearTimeout(debounceRef.current)
        updateParams(input, type)
    }

    const handleGenreSelect = (nextGenre) => {
        const params = { type: 'genre' }
        if (nextGenre) params.genre = nextGenre
        setSearchParams(params, { replace: true })
    }

    const handleTypeChange = (nextType) => {
        if (debounceRef.current) clearTimeout(debounceRef.current)
        updateParams(input, nextType)
    }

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
    const tracks = results.slice(0, visibleLimit)
    const total = type === 'artist' ? artists.length : results.length

    return (
        <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-8 md:px-6">
            <h1 className="text-xl font-semibold text-mb-text">음악 찾기</h1>

            <form role="search" aria-label="음악 검색" onSubmit={handleSubmit} className={`relative mt-4 ${type === 'genre' ? 'hidden' : ''}`}>
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mb-text-2" aria-hidden="true" />
                <input
                    type="search"
                    value={input}
                    onChange={handleInput}
                    placeholder="곡 제목 또는 아티스트를 입력하세요"
                    aria-label="곡 제목 또는 아티스트 검색"
                    className="h-12 w-full rounded-lg bg-mb-surface pl-12 pr-4 text-base text-mb-text placeholder:text-mb-text-2"
                />
            </form>

            <Tabs className="mt-4" label="검색 대상" idBase="song-search" value={type} onChange={handleTypeChange} items={TYPE_ITEMS} />

            <p className="sr-only" role="status">
                {loading ? '검색 중입니다' : hasQuery && !error ? `검색 결과 ${total}건` : ''}
            </p>

            <div {...tabPanelProps('song-search', type)} className="mt-6">
                {type === 'genre' ? (
                    <GenreBrowser selected={genre} onSelect={handleGenreSelect} />
                ) : !hasQuery && type === 'artist' ? (
                    <EmptyState title="아티스트 이름을 검색해 보세요" description="검색창에 이름을 입력하면 결과가 여기에 나타납니다." />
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
                        {recentState === 'error' && <ErrorNotice>최근 평가된 곡을 불러오지 못했습니다.</ErrorNotice>}
                        {recentState === 'ready' && recent.length === 0 && (
                            <EmptyState title="아직 평가된 곡이 없습니다" description="곡을 검색해 첫 리뷰를 남겨 보세요." />
                        )}
                        {recentState === 'ready' && recent.length > 0 && (
                            <div className={GRID}>
                                {recent.map((song) => {
                                    const item = toRecentSong(song)
                                    return <CoverCard key={item.key} {...item} />
                                })}
                            </div>
                        )}
                    </section>
                    </>
                ) : loading ? (
                    <SkeletonGrid count={12} />
                ) : error ? (
                    <ErrorNotice>검색하지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
                ) : total === 0 ? (
                    <EmptyState title="검색 결과가 없습니다" description={`"${query}"에 맞는 ${type === 'artist' ? '아티스트' : '곡'}을 찾지 못했습니다. 철자를 확인해 보세요.`} />
                ) : type === 'artist' ? (
                    <Card padded={false} className="divide-y divide-mb-border overflow-hidden">
                        {artists.map((name) => (
                            <Link key={name} to={`/artists/${encodeURIComponent(name)}`} className="flex min-h-14 items-center gap-3 px-4 hover:bg-mb-surface-2">
                                <Avatar name={name} size={40} />
                                <span className="font-semibold text-mb-text">{name}</span>
                            </Link>
                        ))}
                    </Card>
                ) : (
                    <>
                        <p className="mb-3 text-sm text-mb-text-2">검색 결과 {results.length}곡</p>
                        <div className={GRID}>
                            {tracks.map((track) => {
                                const item = toSearchTrack(track)
                                return <CoverCard key={item.key} {...item} />
                            })}
                        </div>
                        {results.length > visibleLimit && (
                            <div className="mt-6 flex justify-center">
                                <Button variant="secondary" onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}>
                                    더 보기 ({tracks.length} / {results.length})
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}
