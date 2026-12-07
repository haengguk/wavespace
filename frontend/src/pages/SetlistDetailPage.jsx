import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Route, Search } from 'lucide-react'
import api from '../api/axios'
import ConcertBadge from '../components/concert/ConcertBadge'
import { SetlistFmCredit } from '../components/concert/SourceCredit'
import { Button, ErrorNotice, Skeleton } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { logError } from '../utils/logError'
import { formatConcertPeriod } from '../utils/concert'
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

function SongRow({ song, number, artistName }) {
    const linked = Boolean(song.itunesTrackId)
    const name = song.name || '곡명 없음'
    const to = linked ? `/songs/${song.itunesTrackId}` : `/songs?q=${encodeURIComponent(`${artistName} ${song.name}`.trim())}`

    return (
        <li>
            <Link
                to={to}
                className="mb-more flex min-h-12 items-start gap-3 px-4 py-3 transition-colors hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]"
            >
                <span className="w-6 shrink-0 pt-px text-right text-mb-text-2">{number ?? ''}</span>
                <span className="min-w-0 flex-1">
                    <span className={`font-semibold ${song.tape ? 'text-mb-text-2' : 'text-mb-text'}`}>{name}</span>
                    {(song.tape || song.coverArtistName || song.withArtistName) && (
                        <span className="ml-2 inline-flex flex-wrap gap-1 align-[1px]">
                            {song.tape && <ConcertBadge>녹음</ConcertBadge>}
                            {song.coverArtistName && <ConcertBadge>원곡: {song.coverArtistName}</ConcertBadge>}
                            {song.withArtistName && <ConcertBadge>with {song.withArtistName}</ConcertBadge>}
                        </span>
                    )}
                    {song.info && <span className="mt-0.5 block text-sm text-mb-text-2">{song.info}</span>}
                </span>
                {linked ? (
                    <ChevronRight className="mb-more-arrow mt-1 h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
                ) : (
                    <Search className="mt-1 h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
                )}
                <span className="sr-only">{linked ? ', 곡 정보' : ', 곡 검색'}</span>
            </Link>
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

    return (
        <div className="space-y-8">
            {numberSets(setlist.sets).map((set, setIndex) => (
                <section key={setIndex} aria-labelledby={`setlist-set-${setIndex}`}>
                    <h2 id={`setlist-set-${setIndex}`} className="mb-3 text-xl font-semibold text-mb-text">{set.title}</h2>
                    <ol className="divide-y divide-mb-border overflow-hidden rounded-lg bg-mb-surface">
                        {set.songs.map(({ song, number }, songIndex) => (
                            <SongRow key={`${songIndex}-${song.name}`} song={song} number={number} artistName={artistName} />
                        ))}
                    </ol>
                </section>
            ))}
        </div>
    )
}

// setlist.fm 아티스트 이름으로 아티스트 페이지 공연 탭을 엶. iTunes 아티스트 ID는 응답에 없음
const artistConcertsPath = (name) => `/artists/${encodeURIComponent(name)}?tab=concerts`

function BackButton({ artistName }) {
    const navigate = useNavigate()
    const location = useLocation()
    const className = 'mb-more -ml-1 inline-flex h-11 items-center gap-0.5 rounded px-1 text-sm font-semibold text-mb-text-2 hover:text-mb-text'
    const icon = <ChevronLeft className="h-4 w-4" aria-hidden="true" />
    // 바로 들어온 주소면 돌아갈 기록이 없으니 그 아티스트의 공연 탭으로
    if (location.key === 'default') {
        return artistName
            ? <Link to={artistConcertsPath(artistName)} className={className}>{icon}{artistName}</Link>
            : <Link to="/concerts" className={className}>{icon}공연</Link>
    }
    return <button type="button" onClick={() => navigate(-1)} className={className}>{icon}뒤로</button>
}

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
        <div className="mx-auto max-w-[760px] px-4 pb-16 pt-4 md:px-6">
            <BackButton artistName={artistName} />

            <div className="mt-2">
                {setlist.state === 'loading' && (
                    <div aria-busy="true">
                        <Skeleton height={40} width="70%" />
                        <Skeleton height={22} width="45%" className="mt-4" />
                        <Skeleton height={22} width="60%" className="mt-2" />
                        <Skeleton height={320} borderRadius={8} className="mt-10" />
                    </div>
                )}

                {setlist.state === 'error' && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>세트리스트를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={setlist.retry}>다시 시도</Button>
                    </div>
                )}

                {data && (
                    <div className="mb-fade-in">
                        <header>
                            <h1 className="break-words text-headline font-bold leading-tight text-mb-text sm:text-display">
                                {artistName ? (
                                    <>
                                        <Link to={artistConcertsPath(artistName)} className="rounded hover:underline">{artistName}</Link>
                                        {' 세트리스트'}
                                    </>
                                ) : '세트리스트'}
                            </h1>
                            <ul className="mt-4 space-y-2 sm:mt-5">
                                {data.eventDate && (
                                    <li className="flex items-start gap-2 text-title font-semibold text-mb-text sm:text-lead">
                                        <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2 sm:mt-1" aria-hidden="true" />
                                        <span>{formatConcertPeriod(data.eventDate, data.eventDate, { full: true })}</span>
                                    </li>
                                )}
                                {place && (
                                    <li className="flex items-start gap-2 text-body text-mb-text sm:text-lead">
                                        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2 sm:mt-1" aria-hidden="true" />
                                        <span className="min-w-0">{place}</span>
                                    </li>
                                )}
                                {data.tourName && (
                                    <li className="flex items-start gap-2 text-body text-mb-text sm:text-lead">
                                        <Route className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2 sm:mt-1" aria-hidden="true" />
                                        <span className="min-w-0"><span className="sr-only">투어 </span>{data.tourName}</span>
                                    </li>
                                )}
                            </ul>
                            <p className="mt-3 text-sm text-mb-text-2">
                                곡 <span className="font-semibold text-mb-text">{songs.length}</span>개
                                {tapeCount > 0 && <> · 녹음 재생 {tapeCount}개</>}
                                {linkedCount > 0 && <> · Wavespace에 있는 곡 <span className="font-semibold text-mb-text">{linkedCount}</span>개</>}
                            </p>
                            {data.info && (
                                <p className="mt-4 rounded-lg bg-mb-surface px-4 py-3 text-sm text-mb-text-2">{data.info}</p>
                            )}
                        </header>

                        <div className="mt-10">
                            {data.sets.length > 0 ? (
                                <SetlistSets setlist={data} />
                            ) : (
                                <p className="rounded-lg bg-mb-surface px-4 py-5 text-sm text-mb-text-2">
                                    setlist.fm에 이 공연의 곡 목록이 아직 없습니다.
                                </p>
                            )}
                        </div>

                        <div className="mt-10 border-t border-mb-border pt-4">
                            <SetlistFmCredit url={data.url} label={`${artistName ?? ''} setlist on setlist.fm`.trim()} />
                            <p className="mt-1 text-sm text-mb-text-2">곡 순서나 곡명이 틀렸다면 setlist.fm에서 고칠 수 있습니다.</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
