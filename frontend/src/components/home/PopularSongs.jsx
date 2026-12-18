import { useMemo } from 'react'
import useSongListPreviews from '../../hooks/useSongListPreviews'
import { genreLabel } from '../../utils/genreLabel'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { CoverCard, CoverPlay, ErrorNotice, SectionHeader, Shelf, ShelfSkeleton } from '../ui'

const RANKING_PATH = '/rankings?type=SONG&sort=popular'

// 홈 본문 첫 섹션. 평가 많은 순이고 모자라면 차트 곡이 이어짐. 비면 통째로 숨김
export default function PopularSongs({ popular, className = '' }) {
    const { songs, state } = popular
    const tracks = useMemo(() => songs.map((song) => ({ ...song, itunesId: song.itunesTrackId })), [songs])
    // 미리듣기는 곡 목록을 그린 뒤 한 번에 조회. 실패하면 재생 단추만 없음
    const previewAt = useSongListPreviews(tracks, false)
    if (state === 'ready' && songs.length === 0) return null
    // 순위 화면은 평가된 곡만 세므로, 여기 곡이 모두 평가되기 전에는 빈 순위로 보내지 않음
    const ranked = songs.length > 0 && songs.every((song) => song.reviewCount > 0)
    return (
        <section className={className}>
            <SectionHeader title="지금 인기 곡" to={ranked ? RANKING_PATH : undefined} />
            {state === 'error' && <ErrorNotice>인기 곡을 불러오지 못했습니다.</ErrorNotice>}
            {state === 'loading' && <ShelfSkeleton titleLines={2} />}
            {state === 'ready' && (
                <Shelf label="지금 인기 곡">
                    {songs.map((song, index) => {
                        const { preview } = previewAt(index)
                        return (
                            <CoverCard
                                key={song.itunesTrackId}
                                to={`/songs/${song.itunesTrackId}`}
                                cover={song.imageUrl?.replace('100x100', '400x400')}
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
