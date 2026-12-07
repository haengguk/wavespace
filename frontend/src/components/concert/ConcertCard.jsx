import { Link } from 'react-router-dom'
import { areaLabel, artistPath, formatConcertPeriod } from '../../utils/concert'
import ConcertPoster from './ConcertPoster'
import ConcertBadge from './ConcertBadge'

// 제목 링크가 카드 전체를 덮고, 연결된 아티스트 이름만 그 위층에서 따로 눌림
// showArtists: 아티스트 페이지처럼 그 아티스트가 뻔한 곳에서는 끔
export default function ConcertCard({ concert, eager = false, showArtists = true }) {
    const place = [concert.area && areaLabel(concert.area), concert.venueName].filter(Boolean).join(' · ')

    return (
        <article className="group relative min-w-0">
            <ConcertPoster src={concert.posterUrl} eager={eager} />
            {/* 배지는 제목 앞 인라인. 같은 줄 카드들의 제목 윗선이 어긋나지 않음 */}
            <h3 className="mt-2 line-clamp-2 font-semibold leading-snug text-mb-text">
                {concert.foreignTour && <ConcertBadge className="mr-1 inline-block align-[1px]">내한</ConcertBadge>}
                {concert.festival && <ConcertBadge className="mr-1 inline-block align-[1px]">페스티벌</ConcertBadge>}
                <Link
                    to={`/concerts/${concert.kopisId}`}
                    className="rounded after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:outline-offset-2"
                >
                    {concert.title}
                </Link>
            </h3>
            <p className="mt-1 text-sm text-mb-text-2">
                {formatConcertPeriod(concert.startDate, concert.endDate, { openRun: concert.openRun })}
            </p>
            {place && <p className="line-clamp-1 text-sm text-mb-text-2">{place}</p>}
            {showArtists && concert.artists?.length > 0 && (
                <p className="relative z-10 mt-1 line-clamp-1 text-sm">
                    {concert.artists.map((artist, index) => (
                        <span key={artist.itunesArtistId ?? artist.name}>
                            {index > 0 && <span className="text-mb-text-2">, </span>}
                            <Link to={artistPath(artist)} className="inline-block rounded py-0.5 font-semibold text-mb-accent-text hover:underline">
                                {artist.name}
                            </Link>
                        </span>
                    ))}
                </p>
            )}
        </article>
    )
}
