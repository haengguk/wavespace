import { useMemo } from 'react'
import useSongListPreviews from '../../hooks/useSongListPreviews'
import { coverAt } from '../../utils/coverUrl'
import { genreLabel } from '../../utils/genreLabel'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { CoverCard, CoverPlay, ErrorNotice, SectionHeader, Shelf, ShelfSkeleton, Skeleton } from '../ui'

// 홈 본문 첫 섹션. 추천 곡 또는 인기 곡(useFeaturedSongs). 비면 통째로 숨김
export default function PopularSongs({ popular, className = '' }) {
    const { songs, state, title, to } = popular
    const tracks = useMemo(() => songs.map((song) => ({ ...song, itunesId: song.itunesTrackId })), [songs])
    // 미리듣기는 곡 목록을 그린 뒤 한 번에 조회. 실패하면 재생 단추만 없음
    const previewAt = useSongListPreviews(tracks, false)
    if (state === 'ready' && songs.length === 0) return null
    return (
        <section className={className}>
            {/* 추천 곡인지 인기 곡인지는 받아 봐야 알므로 그동안 제목도 같은 높이의 자리만 */}
            {state === 'loading'
                ? <p className="mb-4 text-headline-sm leading-[1.3]" aria-hidden="true"><Skeleton width={180} /></p>
                : <SectionHeader title={title} to={to} />}
            {state === 'error' && <ErrorNotice>곡을 불러오지 못했습니다.</ErrorNotice>}
            {state === 'loading' && <ShelfSkeleton titleLines={2} />}
            {state === 'ready' && (
                <Shelf label={title}>
                    {songs.map((song, index) => {
                        const { preview } = previewAt(index)
                        return (
                            <CoverCard
                                key={song.itunesTrackId}
                                to={`/songs/${song.itunesTrackId}`}
                                cover={coverAt(song.imageUrl, 400)}
                                title={song.title}
                                artist={song.artist}
                                artistTo={artistSubjectPath(song.artist, song.itunesArtistId)}
                                averageRating={song.averageRating}
                                reviewCount={song.reviewCount}
                                meta={[song.releaseYear || null, genreLabel(song.genre)].filter(Boolean).join(' · ')}
                                play={preview && <CoverPlay preview={preview} title={song.title} />}
                            />
                        )
                    })}
                </Shelf>
            )}
        </section>
    )
}
