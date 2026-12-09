import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { CoverCard, EmptyState, ErrorNotice, Skeleton } from '../ui'
import { SITE_NAME } from '../../brand'
import { logError } from '../../utils/logError'

const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6'
const SONG_LIMIT = 24

const toGenreSong = (song) => ({
    key: song.id,
    to: `/songs/${song.itunesTrackId || song.id}`,
    cover: song.imageUrl?.replace('100x100', '300x300'),
    title: song.title,
    artist: song.artist,
    artistTo: artistSubjectPath(song.artist, song.itunesArtistId),
    averageRating: song.averageRating,
    reviewCount: song.reviewCount ?? 0,
})

function SkeletonGrid() {
    return (
        <div className={GRID} aria-busy="true">
            {Array.from({ length: 6 }).map((_, index) => (
                <div key={index}>
                    <Skeleton className="aspect-square" height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
                    <Skeleton width="80%" className="mt-2" />
                    <Skeleton width="50%" />
                </div>
            ))}
        </div>
    )
}

function GenreSongs({ genre }) {
    const [state, setState] = useState({ status: 'loading', songs: [] })

    useEffect(() => {
        let active = true
        api.get(`/api/songs/search?genre=${encodeURIComponent(genre)}&size=${SONG_LIMIT}&sort=reviewCount,desc`)
            .then((response) => {
                if (active) setState({ status: 'ready', songs: response.data.content || [] })
            })
            .catch((error) => {
                logError('Failed to fetch genre songs', error)
                if (active) setState({ status: 'error', songs: [] })
            })
        return () => { active = false }
    }, [genre])

    if (state.status === 'loading') return <SkeletonGrid />
    if (state.status === 'error') return <ErrorNotice>곡을 불러오지 못했습니다.</ErrorNotice>
    if (state.songs.length === 0) return <EmptyState title="이 장르의 곡이 없습니다" description="다른 장르를 선택해 보세요." />
    return (
        <div className={GRID}>
            {state.songs.map((song) => {
                const { key, ...item } = toGenreSong(song)
                return <CoverCard key={key} {...item} />
            })}
        </div>
    )
}

export default function GenreBrowser({ selected, onSelect }) {
    const [state, setState] = useState({ status: 'loading', genres: [] })

    useEffect(() => {
        let active = true
        api.get('/api/songs/genres')
            .then((response) => {
                if (active) setState({ status: 'ready', genres: response.data })
            })
            .catch((error) => {
                logError('Failed to fetch genres', error)
                if (active) setState({ status: 'error', genres: [] })
            })
        return () => { active = false }
    }, [])

    if (state.status === 'loading') return <Skeleton height={36} />
    if (state.status === 'error') return <ErrorNotice>장르를 불러오지 못했습니다.</ErrorNotice>
    if (state.genres.length === 0) {
        return <EmptyState title="아직 등록된 장르가 없습니다" description="곡에 리뷰를 남기면 장르가 이곳에 모입니다." />
    }

    return (
        <section>
            <p className="text-sm text-mb-text-2">{SITE_NAME}에 등록된 곡 중에서 찾습니다</p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="장르">
                {state.genres.map(({ genre, songCount }) => {
                    const active = genre.toLowerCase() === (selected || '').toLowerCase()
                    return (
                        <li key={genre}>
                            <button
                                type="button"
                                aria-pressed={active}
                                onClick={() => onSelect(active ? '' : genre)}
                                className={`min-h-11 rounded-full border px-4 text-sm font-medium transition-colors ${
                                    active
                                        ? 'border-mb-accent bg-mb-accent text-white'
                                        : 'border-mb-border bg-mb-surface text-mb-text hover:bg-mb-surface-2'
                                }`}
                            >
                                {genre} <span className={active ? 'text-white' : 'text-mb-text-2'}>{songCount}</span>
                            </button>
                        </li>
                    )
                })}
            </ul>
            {selected && (
                <div className="mt-6">
                    <h2 className="mb-3 text-xl font-semibold">{selected}</h2>
                    <GenreSongs key={selected.toLowerCase()} genre={selected} />
                </div>
            )}
        </section>
    )
}
