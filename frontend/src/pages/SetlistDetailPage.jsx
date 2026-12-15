import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarDays, MapPin, Route, Search, Star } from 'lucide-react'
import api from '../api/axios'
import SongPreviewButton from '../components/artist/SongPreviewButton'
import useSongPreview from '../components/artist/useSongPreview'
import ConcertBadge from '../components/concert/ConcertBadge'
import { SetlistFmCredit } from '../components/concert/SourceCredit'
import { EmptyState, PageHead, PreviewCredit, Skeleton } from '../components/ui'
import { ROW_LINE, ROW_LINK } from '../components/ui/rowClass'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { logError } from '../utils/logError'
import { formatConcertPeriod } from '../utils/concert'
import { formatAverage } from '../utils/rating'
import NotFoundPage from './NotFoundPage'

// 400(형식)·404(없음, 키 없음)는 같은 404 화면. 429·503은 잠시 뒤 다시 시도
function useSetlist(setlistId) {
    const [result, setResult] = useState({ state: 'loading', data: null })
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        let active = true
        api.get(`/api/setlists/${setlistId}`)
            .then((response) => {
                if (active) setResult({ state: 'ready', data: response.data })
            })
            .catch((error) => {
                const status = error.response?.status
                const notFound = status === 404 || status === 400
                if (!notFound) logError('세트리스트를 불러오지 못했습니다.', error)
                if (active) setResult({ state: notFound ? 'notfound' : 'error', data: null })
            })
        return () => { active = false }
    }, [setlistId, retryKey])

    const retry = () => {
        setResult({ state: 'loading', data: null })
        setRetryKey((key) => key + 1)
    }

    return { ...result, retry }
}

// 본 공연이 여러 세트로 나뉘면 번호를 붙이고, setlist.fm이 준 세트 이름(원문)은 그대로 덧붙임
function setTitle(set, mainIndex, mainCount) {
    const base = set.encore ? `앙코르 ${set.encore}` : mainCount > 1 ? `세트 ${mainIndex}` : '본 공연'
    return set.name ? `${base} · ${set.name}` : base
}

// 찾은 곡은 상세와 미리듣기, 못 찾은 곡은 검색으로. 미리듣기는 세트리스트 순서대로 이어 들음
function SongRow({ song, number, artistName, preview }) {
    const name = song.name || '곡명 없음'
    const linked = Boolean(song.itunesTrackId)
    const to = linked ? `/songs/${song.itunesTrackId}` : `/songs?q=${encodeURIComponent(`${artistName} ${song.name}`.trim())}`

    return (
        <li className={`${ROW_LINE} flex min-h-14 items-center gap-3 py-2.5`}>
            <span className="w-7 shrink-0 tabular-nums text-mb-text-2">{number ?? ''}</span>
            <div className="min-w-0 flex-1">
                <Link to={to} className={`text-title font-semibold [overflow-wrap:anywhere] ${song.tape ? 'text-mb-text-2' : 'text-mb-text'} ${ROW_LINK}`}>
                    {name}
                    {!linked && <span className="sr-only">, 곡 검색</span>}
                </Link>
                {(song.tape || song.coverArtistName || song.withArtistName) && (
                    <span className="ml-2 inline-flex flex-wrap gap-1 align-[1px]">
                        {song.tape && <ConcertBadge>녹음</ConcertBadge>}
                        {song.coverArtistName && <ConcertBadge>원곡: {song.coverArtistName}</ConcertBadge>}
                        {song.withArtistName && <ConcertBadge>with {song.withArtistName}</ConcertBadge>}
                    </span>
                )}
                {song.info && <p className="mt-0.5 text-sm text-mb-text-2">{song.info}</p>}
            </div>
            {song.reviewCount > 0 && (
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-mb-text">
                    <Star className="h-3.5 w-3.5 fill-mb-star text-mb-star-edge" aria-hidden="true" />
                    <span className="sr-only">평균 평점 </span>
                    {formatAverage(song.averageRating)}
                </span>
            )}
            {linked
                ? <SongPreviewButton song={{ ...song, title: name }} preview={preview} eager={false} className="z-10" />
                : <span className="flex h-9 w-9 shrink-0 items-center justify-center text-mb-text-2"><Search className="h-4 w-4" aria-hidden="true" /></span>}
        </li>
    )
}

// 곡 번호는 세트를 넘어 이어지고, 녹음 재생은 setlist.fm처럼 번호 없이
function numberSets(sets) {
    const mainCount = sets.filter((set) => !set.encore).length
    let number = 0
    let mainIndex = 0
    return sets.map((set) => {
        if (!set.encore) mainIndex += 1
        return {
            title: setTitle(set, mainIndex, mainCount),
            songs: set.songs.map((song) => {
                if (!song.tape) number += 1
                return { song, number: song.tape ? null : number }
            }),
        }
    })
}

function SetlistSets({ setlist }) {
    const artistName = setlist.artist?.name ?? ''
    const songs = useMemo(() => setlist.sets.flatMap((set) => set.songs)
        .map((song) => ({ ...song, title: song.name, artist: artistName })), [setlist, artistName])
    const previewOf = useSongPreview(songs)

    return (
        <div className="space-y-10 md:space-y-12">
            {numberSets(setlist.sets).map((set, setIndex) => (
                <section key={setIndex} aria-labelledby={`setlist-set-${setIndex}`}>
                    <h2 id={`setlist-set-${setIndex}`} className="mb-3 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">{set.title}</h2>
                    <ol>
                        {set.songs.map(({ song, number }, songIndex) => (
                            <SongRow key={`${songIndex}-${song.name}`} song={song} number={number} artistName={artistName} preview={previewOf(song)} />
                        ))}
                    </ol>
                </section>
            ))}
        </div>
    )
}

// 연결된 아티스트를 모르면 setlist.fm의 이름으로 찾음
const artistConcertsPath = ({ name, itunesArtistId }) => `/artists/${encodeURIComponent(name)}?${itunesArtistId ? `id=${itunesArtistId}&` : ''}tab=concerts`

export default function SetlistDetailPage() {
    const { setlistId } = useParams()
    const setlist = useSetlist(setlistId)
    const data = setlist.data
    const artistName = data?.artist?.name
    useDocumentTitle(artistName ? `${artistName} 세트리스트` : '세트리스트')

    if (setlist.state === 'notfound') return <NotFoundPage />

    // 목록의 곡 수는 녹음 재생을 포함한 setlist.fm 값이라 여기서는 둘을 나눠 보여 줌
    const allSongs = data ? data.sets.flatMap((set) => set.songs) : []
    const songs = allSongs.filter((song) => !song.tape)
    const tapeCount = allSongs.length - songs.length
    const linkedCount = songs.filter((song) => song.itunesTrackId).length
    const place = data ? [data.venueName, data.cityName, data.countryName].filter(Boolean).join(', ') : ''

    return (
        <div className="mx-auto max-w-[840px] px-5 pb-8 md:px-10 md:pb-16">
            {setlist.state === 'loading' && (
                <div aria-busy="true" className="pt-6 md:pt-12">
                    <Skeleton height={40} width="70%" />
                    <Skeleton height={22} width="45%" className="mt-4" />
                    <Skeleton height={22} width="60%" className="mt-2" />
                    <Skeleton height={44} count={6} className="mt-3" containerClassName="mt-10 block" />
                </div>
            )}

            {setlist.state === 'error' && (
                <div className="pt-6 md:pt-12">
                    <EmptyState
                        titleAs="h1"
                        role="alert"
                        title="세트리스트를 불러오지 못했습니다"
                        description="잠시 후 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={setlist.retry}
                    />
                </div>
            )}

            {data && (
                <div className="mb-fade-in">
                    <PageHead
                        // 뒤로 줄 대신 제목의 이름이 아티스트 화면 링크(인기 곡 전체 화면과 같은 방식)
                        title={artistName ? (
                            <>
                                <Link to={artistConcertsPath(data.artist)} className="rounded hover:underline">{artistName}</Link>
                                {' 세트리스트'}
                            </>
                        ) : '세트리스트'}
                    >
                        <ul className="space-y-1.5 text-body md:text-lead">
                            {data.eventDate && (
                                <li className="flex items-start gap-2 font-semibold text-mb-text">
                                    <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                                    <span>{formatConcertPeriod(data.eventDate, data.eventDate, { full: true })}</span>
                                </li>
                            )}
                            {place && (
                                <li className="flex items-start gap-2 text-mb-text">
                                    <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                                    <span className="min-w-0">{place}</span>
                                </li>
                            )}
                            {data.tourName && (
                                <li className="flex items-start gap-2 text-mb-text">
                                    <Route className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                                    <span className="min-w-0"><span className="text-mb-text-2">투어</span> {data.tourName}</span>
                                </li>
                            )}
                        </ul>
                        {allSongs.length > 0 && (
                            <p className="mt-3 text-sm text-mb-text-2">
                                {songs.length > 0 && <>곡 <span className="font-semibold text-mb-text">{songs.length}</span>개</>}
                                {songs.length > 0 && tapeCount > 0 && ' · '}
                                {tapeCount > 0 && `녹음 재생 ${tapeCount}개`}
                            </p>
                        )}
                        {data.info && (
                            <p className="mt-4 max-w-[68ch] whitespace-pre-line text-body text-mb-text-2">{data.info}</p>
                        )}
                    </PageHead>

                    <div className="mt-4 md:mt-2">
                        {data.sets.length > 0 ? (
                            <SetlistSets setlist={data} />
                        ) : (
                            <p className="text-body text-mb-text-2">setlist.fm에 이 공연의 곡 목록이 아직 없습니다.</p>
                        )}
                    </div>

                    <div className="mt-8 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <SetlistFmCredit url={data.url} label={`${artistName ?? ''} setlist on setlist.fm`.trim()} />
                        {linkedCount > 0 && <PreviewCredit />}
                    </div>
                </div>
            )}
        </div>
    )
}
