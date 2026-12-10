import { artistSubjectPath } from '../../utils/reviewSubject'
import { Button, CoverCard, EmptyState, ErrorNotice, SectionHeader, Skeleton } from '../ui'

const GRID = 'grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6'

export default function RecentSongsSection({
    songs,
    state,
    onRetry,
    title = '최근 평가된 곡',
    emptyTitle = '아직 평가된 곡이 없습니다',
    emptyDescription = '곡을 찾아 첫 리뷰를 남겨 보세요.',
}) {
    const shown = songs.slice(0, 6)

    return (
        <section>
            <SectionHeader title={title} to="/songs" />
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>곡 목록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={onRetry}>다시 시도</Button>
                </div>
            )}
            {state === 'loading' && (
                <div className={GRID} aria-busy="true">
                    {Array.from({ length: 6 }, (_, i) => (
                        <div key={i}>
                            <Skeleton height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
                            <Skeleton width="80%" className="mt-2" />
                            <Skeleton width="50%" />
                        </div>
                    ))}
                </div>
            )}
            {state === 'ready' && shown.length === 0 && (
                <EmptyState title={emptyTitle} description={emptyDescription} actionLabel="음악 찾기" actionTo="/songs" />
            )}
            {state === 'ready' && shown.length > 0 && (
                <div className={GRID}>
                    {shown.map((song) => (
                        <CoverCard
                            key={song.id}
                            to={`/songs/${song.itunesTrackId || song.id}`}
                            cover={song.imageUrl?.replace('100x100', '300x300')}
                            title={song.title}
                            artist={song.artist}
                            artistTo={artistSubjectPath(song.artist, song.itunesArtistId)}
                            averageRating={song.averageRating}
                            reviewCount={song.reviewCount}
                        />
                    ))}
                </div>
            )}
        </section>
    )
}
