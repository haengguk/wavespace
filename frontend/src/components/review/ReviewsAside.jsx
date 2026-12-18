import { Link } from 'react-router-dom'
import { formatAverage } from '../../utils/rating'
import SongPreviewButton from '../artist/SongPreviewButton'
import MoreLink from '../content/MoreLink'
import { CoverArt, Skeleton } from '../ui'
import StarIcon from '../ui/StarIcon'
import WriteReviewButton from './WriteReviewButton'

const SONG_COUNT = 5
const ROW_TITLE = "block truncate text-title font-semibold leading-snug text-mb-text after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

function SongRow({ song }) {
    return (
        <li className="group relative flex items-center gap-3.5 py-3">
            <span className="relative h-12 w-12 shrink-0">
                <CoverArt src={song.imageUrl} alt="" size={48} shadow="" />
                <SongPreviewButton song={song} variant="cover" eager={false} />
            </span>
            <span className="min-w-0 flex-1">
                <Link to={`/songs/${song.itunesTrackId}`} className={ROW_TITLE}>{song.title}</Link>
                <span className="block truncate text-sm leading-snug text-mb-text-2">{song.artist}</span>
            </span>
            {song.reviewCount > 0 && (
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-mb-text">
                    <StarIcon fill={1} className="h-[15px] w-[15px]" />
                    <span className="sr-only">평균 별점</span>
                    {formatAverage(song.averageRating)}
                </span>
            )}
        </li>
    )
}

// 리뷰 탐색의 오른쪽 칸. 리뷰 쓰기와, 무엇을 쓸지 고를 거리인 지금 인기 곡. 인기 곡은 부가 영역이라 실패하거나 비면 숨김
export default function ReviewsAside({ popular }) {
    const songs = popular.songs.slice(0, SONG_COUNT)
    // 순위 화면은 평가된 곡만 세므로, 여기 곡이 모두 평가되기 전에는 빈 순위로 보내지 않음
    const ranked = songs.length > 0 && songs.every((song) => song.reviewCount > 0)
    return (
        <>
            <section className="mb-tile p-[22px]">
                <h2 className="text-lead font-bold tracking-[-0.02em] text-mb-text">방금 들은 곡, 한 줄이면 됩니다</h2>
                <p className="mt-1.5 text-sm text-mb-text-2">별점과 한 문장만 남겨도 리뷰가 됩니다.</p>
                <WriteReviewButton className="mt-4" />
            </section>
            {popular.state === 'loading' && (
                <div aria-busy="true" className="mt-10">
                    <Skeleton width={110} height={20} />
                    <Skeleton count={SONG_COUNT} height={48} borderRadius={10} containerClassName="mt-4 flex flex-col gap-6" />
                </div>
            )}
            {popular.state === 'ready' && songs.length > 0 && (
                <section className="mt-10">
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <h2 className="text-section font-bold tracking-[-0.02em] text-mb-text">지금 인기 곡</h2>
                        {ranked && <MoreLink to="/rankings?type=SONG&sort=popular" title="지금 인기 곡" />}
                    </div>
                    <ul className="divide-y divide-mb-border border-y border-mb-border">
                        {songs.map((song) => <SongRow key={song.itunesTrackId} song={song} />)}
                    </ul>
                </section>
            )}
        </>
    )
}
