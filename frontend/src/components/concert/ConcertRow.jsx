import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { areaLabel, formatConcertPeriod } from '../../utils/concert'
import ConcertPoster from './ConcertPoster'
import ConcertBadge from './ConcertBadge'

// 아티스트 홈 탭의 미리보기처럼 좁은 자리에 쓰는 한 줄 카드. 포스터 비율은 격자와 같은 3:4
export default function ConcertRow({ concert }) {
    const place = [concert.area && areaLabel(concert.area), concert.venueName].filter(Boolean).join(' · ')

    return (
        <li>
            <Link
                to={`/concerts/${concert.kopisId}`}
                className="mb-more flex items-center gap-4 px-1 py-3 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
            >
                <ConcertPoster src={concert.posterUrl} small className="w-14 shrink-0" />
                <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-semibold leading-snug text-mb-text">
                        {concert.status === 'ONGOING' && <ConcertBadge strong className="mr-1 inline-block align-[1px]">공연 중</ConcertBadge>}
                        {concert.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-mb-text-2">
                        {formatConcertPeriod(concert.startDate, concert.endDate, { openRun: concert.openRun })}
                    </span>
                    {place && <span className="block truncate text-sm text-mb-text-2">{place}</span>}
                </span>
                <ChevronRight className="mb-more-arrow h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
            </Link>
        </li>
    )
}
