import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import LandingCover from './LandingCover'
import PreviewButton from './PreviewButton'

const dateText = (value) => {
    if (!value) return ''
    const [, month, day] = value.split('-')
    return `${Number(month)}월 ${Number(day)}일`
}

const concertDates = (concert) => (
    concert.endDate && concert.endDate !== concert.startDate
        ? `${dateText(concert.startDate)} ~ ${dateText(concert.endDate)}`
        : dateText(concert.startDate)
)

// 아티스트의 최근 세트리스트. 곡이 아직 안 올라온 공연은 건너뜀. 카드가 그려질 때만 조회
function useLatestSetlist(artist) {
    const list = useApiData(artist ? `/api/artists/${encodeURIComponent(artist)}/setlists` : null)
    const setlists = list.data?.setlists ?? []
    const latest = setlists.find((item) => item.songCount > 0) ?? setlists[0] ?? null
    const detail = useApiData(latest ? `/api/setlists/${latest.id}` : null)
    const loading = list.state === 'loading' || (latest && detail.state === 'loading')
    return { setlist: detail.data ?? null, loading }
}

export function ConcertLink({ concert, className = '' }) {
    return (
        <Link
            to={`/concerts/${concert.kopisId}`}
            className={`group flex gap-4 rounded-[18px] bg-white p-3 pr-5 transition-colors hover:bg-[#fbfbfc] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text ${className}`}
        >
            {concert.posterUrl
                ? <img src={concert.posterUrl} alt="" loading="lazy" className="h-[124px] w-[92px] shrink-0 rounded-[10px] bg-[#f5f5f7] object-cover" />
                : <span aria-hidden="true" className="h-[124px] w-[92px] shrink-0 rounded-[10px] bg-[#e8e8ed]" />}
            <div className="min-w-0 flex-1 py-1">
                <p className="text-[14px] font-semibold text-mb-text-2">다가오는 공연</p>
                <p className="mt-1 line-clamp-2 break-keep text-[17px] font-bold leading-snug text-mb-text">{concert.title}</p>
                <p className="mt-2 flex items-center gap-1.5 text-[14px] text-mb-text-2">
                    <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
                    <span className="tabular-nums">{concertDates(concert)}</span>
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[14px] text-mb-text-2">
                    <MapPin aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{[concert.venueName, concert.area].filter(Boolean).join(' · ')}</span>
                </p>
            </div>
            <ArrowUpRight aria-hidden="true" className="mt-1 size-5 shrink-0 text-mb-text-2 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
    )
}

// lead 곡 아티스트의 최근 세트리스트. 순위에 있는 곡은 '인기 곡' 표시
export function SetlistCard({ tracks, lead, className = '' }) {
    const { setlist, loading } = useLatestSetlist(lead?.artist ?? null)
    const songs = (setlist?.sets ?? []).flatMap((set) => set.songs ?? []).slice(0, 6)
    const ranked = new Set(tracks.map((track) => track.itunesId))

    return (
        <div className={`min-w-0 rounded-[18px] bg-white p-5 sm:p-7 ${className}`}>
            {setlist ? (
                <>
                    <p className="text-[14px] font-semibold text-mb-text-2">{setlist.artist?.name ?? lead?.artist} 최근 세트리스트</p>
                    <p className="mt-1 text-[17px] font-bold text-mb-text">
                        <span className="tabular-nums">{setlist.eventDate?.replaceAll('-', '.')}</span>
                        {' · '}
                        {[setlist.venueName, setlist.cityName].filter(Boolean).join(', ')}
                    </p>
                    <ol className="mt-5">
                        {songs.map((song, index) => (
                            <li key={`${song.name}-${index}`} className="flex items-center gap-3 border-t border-[#e8e8ed] py-2.5 first:border-t-0">
                                <span className="w-5 shrink-0 text-right text-[15px] font-bold tabular-nums text-mb-text-2">{index + 1}</span>
                                <LandingCover src={song.imageUrl} px={100} className="size-10 shrink-0 rounded-[8px]" />
                                <p className="min-w-0 flex-1 truncate text-[15px] font-semibold text-mb-text">
                                    {song.name}
                                    {song.itunesTrackId && ranked.has(song.itunesTrackId) && (
                                        <span className="ml-2 rounded-full bg-mb-text px-2 py-0.5 align-middle text-[14px] font-bold text-white">인기 곡</span>
                                    )}
                                </p>
                                {song.previewUrl && (
                                    <PreviewButton
                                        track={{ id: String(song.itunesTrackId), itunesId: song.itunesTrackId, title: song.name, artist: setlist.artist?.name ?? '', cover: song.imageUrl, previewUrl: song.previewUrl }}
                                        size={44}
                                        tone="soft"
                                    />
                                )}
                            </li>
                        ))}
                    </ol>
                    <Link
                        to={`/setlists/${setlist.id}`}
                        className="mt-4 inline-flex h-11 items-center gap-1 rounded-full text-[15px] font-bold text-mb-text underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                    >
                        세트리스트 전체 보기
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                </>
            ) : loading ? (
                <div aria-hidden="true" className="h-[360px] animate-pulse rounded-[12px] bg-[#f5f5f7]" />
            ) : (
                <p className="py-10 text-center text-[15px] text-mb-text-2">최근 세트리스트를 아직 불러올 수 없습니다.</p>
            )}
        </div>
    )
}
