import { artistSubjectPath } from '../../utils/reviewSubject'
import { CoverCard, ErrorNotice, SectionHeader, Shelf, Skeleton } from '../ui'

const SKELETONS = Array.from({ length: 6 }, (_, index) => index)

// 홈 본문 첫 섹션. 순위 화면의 '많이 평가된 곡'과 같은 순서라 모두 보기는 그리로 감. 비면 통째로 숨김
export default function PopularSongs({ popular, className = '' }) {
    const { songs, state } = popular
    if (state === 'ready' && songs.length === 0) return null
    return (
        <section className={className}>
            <SectionHeader title="지금 인기 곡" to="/rankings?type=SONG&sort=popular" moreLabel="모두 보기" />
            {state === 'error' && <ErrorNotice>인기 곡을 불러오지 못했습니다.</ErrorNotice>}
            {state === 'loading' && (
                <div aria-busy="true">
                    <Shelf>
                        {SKELETONS.map((key) => (
                            <div key={key}>
                                <Skeleton height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />
                                <Skeleton width="70%" className="mt-2" />
                            </div>
                        ))}
                    </Shelf>
                </div>
            )}
            {state === 'ready' && (
                <Shelf label="지금 인기 곡">
                    {songs.map((song) => (
                        <CoverCard
                            key={song.itunesTrackId}
                            to={`/songs/${song.itunesTrackId}`}
                            cover={song.imageUrl?.replace('100x100', '400x400')}
                            title={song.title}
                            artist={song.artist}
                            artistTo={artistSubjectPath(song.artist, song.itunesArtistId)}
                            averageRating={song.averageRating}
                            reviewCount={song.reviewCount}
                        />
                    ))}
                </Shelf>
            )}
        </section>
    )
}
