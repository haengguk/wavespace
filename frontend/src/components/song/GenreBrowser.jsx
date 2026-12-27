import { useLayoutEffect, useRef } from 'react'
import { useApiData } from '../../hooks/useApiData'
import { coverAt } from '../../utils/coverUrl'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { Button, CoverCard, CoverGrid, CoverGridSkeleton, EmptyState, ErrorNotice, SectionHeader, Skeleton } from '../ui'
import { chipClass } from '../ui/chipClass'

const SONG_LIMIT = 24

function RetryNotice({ onRetry, children }) {
    return (
        <div className="flex items-center gap-2">
            <ErrorNotice>{children}</ErrorNotice>
            <Button variant="ghost" className="h-11 px-3" onClick={onRetry}>다시 시도</Button>
        </div>
    )
}

function GenreSongs({ genre }) {
    const { data, state, retry } = useApiData(`/api/songs/search?genreCode=${genre.code}&size=${SONG_LIMIT}`)
    const songs = data?.content ?? []

    return (
        <section aria-label={genre.label} className="mt-8 md:mt-10">
            <SectionHeader small title={genre.label} to={`/rankings?type=SONG&sort=popular&genre=${genre.code}`} moreLabel="순위 보기" />
            {state === 'loading' && <CoverGridSkeleton count={6} />}
            {state === 'error' && <RetryNotice onRetry={retry}>곡을 불러오지 못했습니다.</RetryNotice>}
            {state === 'ready' && songs.length === 0 && (
                <EmptyState title="아직 이 장르의 곡이 없습니다" description="다른 장르를 선택해 보세요." />
            )}
            {songs.length > 0 && (
                <CoverGrid className="mb-fade-in">
                    {songs.map((song) => (
                        <CoverCard
                            key={song.id}
                            to={`/songs/${song.itunesTrackId || song.id}`}
                            cover={coverAt(song.imageUrl, 300)}
                            title={song.title}
                            artist={song.artist}
                            artistTo={artistSubjectPath(song.artist, song.itunesArtistId)}
                            averageRating={song.averageRating}
                            reviewCount={song.reviewCount ?? 0}
                        />
                    ))}
                </CoverGrid>
            )}
        </section>
    )
}

// md 미만은 한 줄을 화면 끝까지 가로로 넘겨 첫 화면에 곡이 바로 보이게 함.
// 넘기는 칸이 알약의 초점 테두리를 위아래로 자르지 않도록 4px씩 여유
function GenreChips({ genres, current, onSelect }) {
    const listRef = useRef(null)
    const openedRef = useRef(false)

    // 고른 알약이 줄 밖에 있거나 잘려 있으면 가운데로. 화면을 열 때는 움직임 없이
    useLayoutEffect(() => {
        const opened = openedRef.current
        openedRef.current = true
        const list = listRef.current
        const chip = list?.querySelector('[aria-pressed="true"]')
        if (!chip || list.scrollWidth <= list.clientWidth) return
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        list.scrollTo({ left: chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2, behavior: opened && !reduced ? 'smooth' : 'auto' })
    }, [current])

    return (
        <div
            ref={listRef}
            role="group"
            aria-label="장르"
            className="relative -mx-5 -my-1 flex gap-2 overflow-x-auto px-5 py-1 mb-scrollbar-none md:mx-0 md:flex-wrap md:overflow-visible md:px-0"
        >
            {genres.map((genre) => (
                <button
                    key={genre.code}
                    type="button"
                    aria-pressed={genre.code === current}
                    onClick={() => onSelect(genre.code)}
                    className={chipClass(genre.code === current)}
                >
                    {genre.label}
                </button>
            ))}
        </div>
    )
}

// 장르 탭. 순위·리뷰의 장르 조건과 같은 목록. iTunes 장르 이름을 그대로 늘어놓으면 수십 개라 고르기 어려움.
// 고르지 않았거나 모르는 값이면 첫 장르를 보여 들어오자마자 곡이 있게 함
export default function GenreBrowser({ selected, onSelect }) {
    const { data, state, retry } = useApiData('/api/genres/preferred')
    const genres = data ?? []
    const current = genres.find((genre) => genre.code === selected) ?? genres[0]

    if (state === 'loading') return <Skeleton height={36} />
    if (state === 'error') return <RetryNotice onRetry={retry}>장르를 불러오지 못했습니다.</RetryNotice>

    return (
        <>
            <GenreChips genres={genres} current={current?.code} onSelect={onSelect} />
            {current && <GenreSongs key={current.code} genre={current} />}
        </>
    )
}
