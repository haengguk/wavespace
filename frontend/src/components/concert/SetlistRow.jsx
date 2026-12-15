import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { ROW_LINE, ROW_LINK } from '../ui/rowClass'
import { formatConcertPeriod } from '../../utils/concert'

// 세트리스트 한 줄. 줄 전체가 상세 링크. 약관상 필요한 setlist.fm 링크는 목록 아래 출처(SetlistFmCredit)가 맡음
// 제목은 날짜. 여러 아티스트가 섞이는 공연 상세에서는 앞에 아티스트 이름
export default function SetlistRow({ setlist, artistName, className = '' }) {
    const place = [setlist.venueName, setlist.cityName, setlist.countryCode].filter(Boolean).join(', ')
    const date = formatConcertPeriod(setlist.eventDate, setlist.eventDate, { full: true })
    const sub = [place, setlist.tourName].filter(Boolean).join(' · ')

    return (
        <li className={`${ROW_LINE} mb-more flex min-h-16 items-center gap-3 py-2.5 ${className}`}>
            <div className="min-w-0 flex-1">
                <Link to={`/setlists/${setlist.id}`} className={`block truncate text-title font-semibold tabular-nums text-mb-text ${ROW_LINK}`}>
                    {artistName && <>{artistName}<span className="font-normal text-mb-text-2"> · </span></>}
                    {date}
                </Link>
                {sub && <p className="truncate text-sm tabular-nums text-mb-text-2">{sub}</p>}
            </div>
            <span className="shrink-0 text-sm tabular-nums text-mb-text-2">
                {setlist.songCount > 0 ? `${setlist.songCount}곡` : '곡 목록 없음'}
            </span>
            <ChevronRight className="mb-more-arrow h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
        </li>
    )
}
