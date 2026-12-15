import { Link } from 'react-router-dom'
import { areaLabel, artistPath, concertLabels, formatConcertPeriod } from '../../utils/concert'
import ConcertPoster from './ConcertPoster'

// 좁은 카드에서 가운뎃점만 줄 끝에 남지 않도록 줄바꿈 없는 공백
const LABEL_GAP = '\u00a0·\u00a0'

// 제목 링크가 카드 전체를 덮고, 연결된 아티스트 이름만 그 위층에서 따로 눌림
// showArtists: 아티스트 페이지처럼 그 아티스트가 뻔한 곳에서는 끔
export default function ConcertCard({ concert, eager = false, showArtists = true }) {
    const when = [formatConcertPeriod(concert.startDate, concert.endDate, { openRun: concert.openRun }), ...concertLabels(concert)].join(LABEL_GAP)
    const [venueHead, ...venueRest] = (concert.venueName ?? '').split(' ')

    return (
        <article className="group relative min-w-0">
            <div className="mb-cover-lift">
                <ConcertPoster src={concert.posterUrl} eager={eager} />
            </div>
            <h3 className="mt-2 line-clamp-2 font-semibold leading-snug text-mb-text">
                <Link
                    to={`/concerts/${concert.kopisId}`}
                    className="rounded after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:outline-offset-2"
                >
                    {concert.title}
                </Link>
            </h3>
            <p className="mt-1 text-sm text-mb-text-2">{when}</p>
            {(concert.area || venueHead) && (
                <p className="line-clamp-2 text-sm text-mb-text-2">
                    {concert.area && <span className={`whitespace-nowrap ${venueHead ? 'mr-2' : ''}`}>{areaLabel(concert.area)}</span>}
                    {concert.area && ' '}
                    {/* 가운뎃점은 장소 첫 단어 왼쪽 바깥에 붙임. 장소가 다음 줄로 내려가면 칸 밖이라 잘려 줄 앞뒤에 점이 남지 않음 */}
                    <span className={concert.area ? "relative before:absolute before:right-full before:mr-1 before:content-['·']" : ''}>{venueHead}</span>
                    {venueRest.length > 0 && ` ${venueRest.join(' ')}`}
                </p>
            )}
            {showArtists && concert.artists?.length > 0 && (
                <p className="relative z-10 mt-1 line-clamp-2 text-sm leading-6 text-mb-text-2 [overflow-wrap:anywhere]">
                    <span className="mr-0.5">출연</span>{' '}
                    {concert.artists.map((artist, index) => (
                        <span key={artist.itunesArtistId ?? artist.name}>
                            {index > 0 && ', '}
                            <Link to={artistPath(artist)} className="rounded py-1 font-semibold text-mb-accent-text hover:underline">
                                {artist.name}
                            </Link>
                        </span>
                    ))}
                </p>
            )}
        </article>
    )
}
