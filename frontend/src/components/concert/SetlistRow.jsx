import { Link } from 'react-router-dom'
import { ArrowUpRight, ChevronRight } from 'lucide-react'
import { formatConcertPeriod } from '../../utils/concert'

// 행 본문은 세트리스트 상세로, 끝의 화살표는 setlist.fm 원본으로. 약관상 세트리스트가 보이는 곳마다 원본 링크
export default function SetlistRow({ setlist, artistName }) {
    const place = [setlist.venueName, setlist.cityName, setlist.countryCode].filter(Boolean).join(', ')
    const date = formatConcertPeriod(setlist.eventDate, setlist.eventDate, { full: true })

    return (
        <li className="flex">
            <Link
                to={`/setlists/${setlist.id}`}
                className="mb-more min-w-0 flex-1 px-4 py-3 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
            >
                <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate font-semibold text-mb-text">
                        {artistName && <>{artistName}<span className="font-normal text-mb-text-2"> · </span></>}
                        {date}
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5 text-sm text-mb-text-2">
                        {setlist.songCount > 0 ? `${setlist.songCount}곡` : '곡 목록 없음'}
                        <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                    </span>
                </span>
                {(place || setlist.tourName) && (
                    <span className="mt-0.5 block truncate text-sm text-mb-text-2">
                        {[place, setlist.tourName].filter(Boolean).join(' · ')}
                    </span>
                )}
            </Link>
            <a
                href={setlist.url}
                target="_blank"
                rel="noopener"
                aria-label={`${artistName ? `${artistName} ` : ''}${date} setlist on setlist.fm (새 창)`}
                title="setlist.fm에서 보기"
                className="mb-ext flex w-12 shrink-0 items-center justify-center border-l border-mb-border text-mb-text-2 transition-colors hover:bg-mb-surface-2 hover:text-mb-text focus-visible:outline-offset-[-2px]"
            >
                <ArrowUpRight className="mb-ext-arrow h-4 w-4" aria-hidden="true" />
            </a>
        </li>
    )
}
