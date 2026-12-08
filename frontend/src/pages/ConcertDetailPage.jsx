import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, ChevronRight, MapPin } from 'lucide-react'
import api from '../api/axios'
import ConcertBadge from '../components/concert/ConcertBadge'
import ConcertMeta from '../components/concert/ConcertMeta'
import ConcertPoster from '../components/concert/ConcertPoster'
import ConcertSetlists from '../components/concert/ConcertSetlists'
import TicketLinks from '../components/concert/TicketLinks'
import { KopisCredit } from '../components/concert/SourceCredit'
import { BackButton, Button, ErrorNotice, Skeleton } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { logError } from '../utils/logError'
import { STATUS_LABELS, areaLabel, artistPath, formatConcertPeriod, naverMapUrl } from '../utils/concert'
import NotFoundPage from './NotFoundPage'

// 400(형식 오류)·404(없음·내린 공연)는 같은 404 화면
function useConcert(kopisId) {
    const [result, setResult] = useState({ state: 'loading', data: null })
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        let active = true
        api.get(`/api/concerts/${kopisId}`)
            .then((response) => {
                if (active) setResult({ state: 'ready', data: response.data })
            })
            .catch((error) => {
                const status = error.response?.status
                if (status !== 404 && status !== 400) logError('공연 정보를 불러오지 못했습니다.', error)
                if (active) setResult({ state: status === 404 || status === 400 ? 'notfound' : 'error', data: null })
            })
        return () => { active = false }
    }, [kopisId, retryKey])

    const retry = () => {
        setResult({ state: 'loading', data: null })
        setRetryKey((key) => key + 1)
    }

    return { ...result, retry }
}

function BackLink() {
    return <BackButton to="/concerts" label="공연" />
}

function DetailSkeleton() {
    return (
        <div aria-busy="true">
            <div className="flex gap-5 sm:gap-8">
                <Skeleton className="aspect-[3/4] w-[120px] sm:w-[220px] lg:w-[280px]" borderRadius={4} containerClassName="shrink-0 self-start" />
                <div className="min-w-0 flex-1">
                    <Skeleton height={40} width="80%" />
                    <Skeleton height={22} width="50%" className="mt-4" />
                    <Skeleton height={22} width="40%" className="mt-2" />
                </div>
            </div>
            <Skeleton height={240} borderRadius={8} className="mt-10" />
        </div>
    )
}

function ConcertHeader({ concert }) {
    const venue = concert.venue
    const venueName = venue?.name || concert.venueName
    const mapQuery = venue?.address || venueName
    const period = formatConcertPeriod(concert.startDate, concert.endDate, { full: true, openRun: concert.openRun })

    return (
        <header className="flex flex-col gap-4 sm:flex-row sm:gap-8">
            <div className="flex items-start gap-4 sm:contents">
                <ConcertPoster src={concert.posterUrl} alt={`${concert.title} 포스터`} eager className="w-[104px] shrink-0 self-start sm:w-[220px] lg:w-[280px]" />
                <div className="min-w-0 flex-1 sm:hidden">
                    <div className="flex flex-wrap gap-1">
                        <ConcertBadge strong={concert.status === 'ONGOING'}>{STATUS_LABELS[concert.status]}</ConcertBadge>
                        {concert.foreignTour && <ConcertBadge>내한</ConcertBadge>}
                        {concert.festival && <ConcertBadge>페스티벌</ConcertBadge>}
                    </div>
                    <h1 className="mt-2 break-words text-headline-sm font-bold leading-tight text-mb-text">
                        {concert.title}
                    </h1>
                </div>
            </div>
            <div className="min-w-0 flex-1 sm:pt-2">
                <div className="hidden flex-wrap gap-1 sm:flex">
                    <ConcertBadge strong={concert.status === 'ONGOING'}>{STATUS_LABELS[concert.status]}</ConcertBadge>
                    {concert.foreignTour && <ConcertBadge>내한</ConcertBadge>}
                    {concert.festival && <ConcertBadge>페스티벌</ConcertBadge>}
                </div>
                <h1 className="mt-3 hidden break-words text-display-sm font-bold leading-tight text-mb-text sm:block lg:text-display">
                    {concert.title}
                </h1>

                <ul className="space-y-2 sm:mt-6">
                    <li className="flex items-start gap-2 text-title font-semibold text-mb-text sm:text-lead">
                        <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2 sm:mt-1" aria-hidden="true" />
                        <span>{period}</span>
                    </li>
                    {venueName && (
                        <li className="flex items-start gap-2 text-body text-mb-text sm:text-lead">
                            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2 sm:mt-1" aria-hidden="true" />
                            <span className="min-w-0">
                                {concert.area && <span className="text-mb-text-2">{areaLabel(concert.area)} · </span>}
                                {venueName}
                                {' '}
                                <a
                                    href={naverMapUrl(mapQuery)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mb-ext relative ml-1 inline-flex items-center gap-0.5 whitespace-nowrap rounded text-sm font-semibold text-mb-accent-text before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:underline"
                                >
                                    네이버 지도
                                    <ArrowUpRight className="mb-ext-arrow h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="sr-only">(새 창)</span>
                                </a>
                            </span>
                        </li>
                    )}
                </ul>

                {concert.artists.length > 0 && (
                    <div className="mt-5 sm:mt-6">
                        <h2 className="sr-only">출연 아티스트</h2>
                        <ul className="flex flex-wrap gap-2">
                            {concert.artists.map((artist) => (
                                <li key={artist.itunesArtistId ?? artist.name}>
                                    <Link
                                        to={artistPath(artist)}
                                        className="mb-chip mb-more relative inline-flex h-9 items-center gap-0.5 rounded-full border border-mb-border/80 bg-mb-surface pl-3.5 pr-2.5 text-sm font-semibold text-mb-text before:absolute before:inset-x-0 before:-inset-y-1 before:content-[''] hover:bg-mb-surface-2"
                                    >
                                        {artist.name}
                                        <ChevronRight className="mb-more-arrow h-4 w-4 text-mb-text-2" aria-hidden="true" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </header>
    )
}

export default function ConcertDetailPage() {
    const { kopisId } = useParams()
    const concert = useConcert(kopisId)
    const data = concert.data
    useDocumentTitle(data?.title ?? '공연')

    if (concert.state === 'notfound') return <NotFoundPage />

    const venue = data?.venue
    const pending = data && !data.detailFetchedAt
    const showTickets = data && data.status !== 'PAST'
    const showSetlists = data && data.status !== 'UPCOMING' && data.artists.length > 0

    return (
        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-2 md:px-6 md:pb-16 md:pt-4">
            <BackLink />

            <div className="mt-1 md:mt-2">
                {concert.state === 'loading' && <DetailSkeleton />}
                {concert.state === 'error' && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>공연 정보를 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={concert.retry}>다시 시도</Button>
                    </div>
                )}

                {data && (
                    <div className="mb-fade-in">
                        <ConcertHeader concert={data} />

                        <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-6 md:mt-10 md:gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]">
                            <div className="min-w-0 space-y-6 md:space-y-10">
                                <section aria-labelledby="concert-info-heading">
                                    <h2 id="concert-info-heading" className="mb-3 text-xl font-semibold text-mb-text">공연 정보</h2>
                                    <div className="rounded-lg border border-mb-border/80 bg-mb-surface p-4 sm:p-5">
                                        {pending && (
                                            <p className="mb-4 text-sm text-mb-text-2">
                                                시간·가격·출연진은 아직 불러오지 못했습니다. 다음 동기화 뒤에 채워집니다.
                                            </p>
                                        )}
                                        <ConcertMeta
                                            items={[
                                                { label: '기간', value: formatConcertPeriod(data.startDate, data.endDate, { full: true, openRun: data.openRun }) },
                                                { label: '공연 시간', value: data.scheduleText },
                                                { label: '공연장', value: venue?.address ? `${venue.name}\n${venue.address}` : venue?.name || data.venueName },
                                                { label: '관람 연령', value: data.ageLimit },
                                                { label: '러닝타임', value: data.runtime },
                                                { label: '가격', value: data.priceText },
                                                { label: '출연진', value: data.castText },
                                                { label: '제작진', value: data.crewText },
                                                { label: '기획·제작', value: data.producerText },
                                                { label: '장르', value: data.genreName },
                                            ]}
                                        />
                                    </div>
                                </section>

                                {showSetlists && <ConcertSetlists kopisId={data.kopisId} />}
                            </div>

                            {showTickets && (
                                <aside aria-labelledby="concert-tickets-heading" className="row-start-1 lg:row-start-auto">
                                    <h2 id="concert-tickets-heading" className="mb-3 text-xl font-semibold text-mb-text">예매처</h2>
                                    <TicketLinks links={data.ticketLinks} />
                                </aside>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <KopisCredit text={data?.attribution || undefined} className="mt-12" />
        </div>
    )
}
