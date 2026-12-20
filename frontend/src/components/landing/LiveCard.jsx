import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { SetlistFmCredit } from '../concert/SourceCredit'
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

// 다가오는 공연 한 줄. KOPIS 포스터는 저작물이라 자르지 않고 칸 안에 맞춤
function ConcertRow({ concert }) {
    return (
        <Link
            to={`/concerts/${concert.kopisId}`}
            className="group -m-2 flex gap-4 rounded-[20px] p-2 transition-colors hover:bg-mb-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
        >
            <span className="flex h-[124px] w-[92px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-mb-surface-2">
                {concert.posterUrl && <img src={concert.posterUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />}
            </span>
            <span className="min-w-0 flex-1 py-1">
                <span className="block text-sm font-semibold text-mb-text-2">다가오는 공연</span>
                <span className="mt-1 line-clamp-2 block break-keep text-lead font-bold leading-snug text-mb-text">{concert.title}</span>
                <span className="mt-2 flex items-center gap-1.5 text-sm text-mb-text-2">
                    <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
                    <span className="tabular-nums">{concertDates(concert)}</span>
                </span>
                <span className="mt-1 flex items-center gap-1.5 text-sm text-mb-text-2">
                    <MapPin aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{[concert.venueName, concert.area].filter(Boolean).join(' · ')}</span>
                </span>
            </span>
            <ArrowUpRight aria-hidden="true" className="mt-1 size-5 shrink-0 text-mb-text-2 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
    )
}

// lead 곡 아티스트의 최근 세트리스트. 랜딩에 고른 곡은 '인기 곡' 표시, setlist.fm 약관대로 원문 링크
function Setlist({ tracks, lead }) {
    const { setlist, loading } = useLatestSetlist(lead?.artist ?? null)
    const songs = (setlist?.sets ?? []).flatMap((set) => set.songs ?? []).slice(0, 6)
    const ranked = new Set(tracks.map((track) => track.itunesId))
    const artistName = setlist?.artist?.name ?? lead?.artist ?? ''

    if (loading) return <div aria-hidden="true" className="h-[360px] rounded-[16px] bg-mb-surface-2 motion-safe:animate-pulse" />
    if (!setlist) return <p className="py-10 text-center text-body text-mb-text-2">최근 세트리스트를 아직 불러올 수 없습니다.</p>

    return (
        <>
            <p className="text-sm font-semibold text-mb-text-2">{artistName} 최근 세트리스트</p>
            <p className="mt-1 text-lead font-bold text-mb-text">
                <span className="tabular-nums">{setlist.eventDate?.replaceAll('-', '.')}</span>
                {' · '}
                {[setlist.venueName, setlist.cityName].filter(Boolean).join(', ')}
            </p>
            <ol className="mt-4">
                {songs.map((song, index) => (
                    <li key={`${song.name}-${index}`} className="flex items-center gap-3 border-t border-mb-border py-2.5 first:border-t-0">
                        <span className="w-5 shrink-0 text-right text-body font-bold tabular-nums text-mb-text-2">{index + 1}</span>
                        <LandingCover src={song.imageUrl} px={100} className="size-10 shrink-0 rounded-[8px]" />
                        <p className="min-w-0 flex-1 truncate text-body font-semibold text-mb-text">
                            {song.name}
                            {song.itunesTrackId && ranked.has(song.itunesTrackId) && (
                                <span className="ml-2 rounded-full bg-mb-accent px-2 py-0.5 align-middle text-sm font-bold text-mb-accent-ink">인기 곡</span>
                            )}
                        </p>
                        {song.previewUrl && (
                            <PreviewButton
                                track={{ id: String(song.itunesTrackId), itunesId: song.itunesTrackId, title: song.name, artist: artistName, cover: song.imageUrl, previewUrl: song.previewUrl }}
                                size={44}
                                tone="soft"
                            />
                        )}
                    </li>
                ))}
            </ol>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <Link
                    to={`/setlists/${setlist.id}`}
                    className="inline-flex h-11 items-center gap-1 rounded-full text-body font-bold text-mb-text underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                >
                    세트리스트 모두 보기
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                </Link>
                {setlist.url && <SetlistFmCredit url={setlist.url} artistName={artistName} />}
            </div>
        </>
    )
}

// 공연 탭 그림. 다가오는 공연과 세트리스트를 회색 면 하나에 구분선으로 나눠 담음(카드 중첩 없음)
export default function LiveCard({ tracks, concert, lead }) {
    return (
        <div className="mb-tile rounded-[28px] p-5 sm:p-7">
            {concert && (
                <>
                    <ConcertRow concert={concert} />
                    <div aria-hidden="true" className="my-5 border-t border-mb-border" />
                </>
            )}
            <Setlist tracks={tracks} lead={lead} />
        </div>
    )
}
