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
import { BackButton, EmptyState, SectionHeader, Skeleton } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { logError } from '../utils/logError'
import { areaLabel, artistPath, concertLabels, formatConcertPeriod, naverMapUrl, STATUS_LABELS } from '../utils/concert'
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

// 포스터는 sm부터 두 줄(제목·일정)에 걸치고 글은 포스터 아래 끝에 맞춤. 휴대폰은 일정이 포스터 아래 전체 폭
const HEAD_GRID = 'grid grid-cols-[112px_minmax(0,1fr)] gap-x-5 gap-y-5 sm:grid-cols-[200px_minmax(0,1fr)] sm:grid-rows-[1fr_auto] sm:gap-x-8 sm:gap-y-0 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-x-12'

function DetailSkeleton() {
    return (
        <div aria-busy="true">
            <div className={HEAD_GRID}>
                <Skeleton className="aspect-[3/4]" borderRadius={10} containerClassName="sm:row-span-2" />
                <div className="min-w-0 sm:row-span-2 sm:self-end">
                    <Skeleton height={36} width="80%" />
                    <Skeleton height={22} width="50%" className="mt-3" />
                    <Skeleton height={22} width="40%" className="mt-1" />
                </div>
            </div>
            <Skeleton height={44} count={4} className="mt-3" containerClassName="mt-10 block md:mt-14" />
        </div>
    )
}

function ConcertHeader({ concert, venueName }) {
    const period = formatConcertPeriod(concert.startDate, concert.endDate, { full: true, openRun: concert.openRun })

    return (
        <header className={HEAD_GRID}>
            <ConcertPoster
                src={concert.posterUrl}
                alt={`${concert.title} 포스터`}
                eager
                className="w-full self-start sm:row-span-2"
            />
            <div className="min-w-0 sm:self-end">
                <div className="flex flex-wrap gap-1">
                    <ConcertBadge strong={concert.status === 'ONGOING'}>{STATUS_LABELS[concert.status]}</ConcertBadge>
                    {concertLabels(concert).map((label) => <ConcertBadge key={label}>{label}</ConcertBadge>)}
                </div>
                <h1 className="mt-2 text-section font-extrabold leading-tight tracking-[-0.03em] text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] sm:mt-3 sm:text-headline lg:text-display">
                    {concert.title}
                </h1>
                {concert.artists.length > 0 && (
                    <>
                        <h2 className="sr-only">출연 아티스트</h2>
                        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                            {concert.artists.map((artist) => (
                                <li key={artist.itunesArtistId ?? artist.name}>
                                    <Link
                                        to={artistPath(artist)}
                                        className="mb-more relative inline-flex items-center gap-0.5 rounded text-body font-bold text-mb-text before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] hover:underline md:text-lead"
                                    >
                                        {artist.name}
                                        <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
            <ul className="col-span-2 min-w-0 space-y-1.5 text-body sm:col-span-1 sm:col-start-2 sm:mt-5 sm:text-lead">
                <li className="flex items-start gap-2 font-semibold text-mb-text">
                    <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                    <span>{period}</span>
                </li>
                {venueName && (
                    <li className="flex items-start gap-2 text-mb-text">
                        <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-mb-text-2" aria-hidden="true" />
                        <span className="min-w-0">{[concert.area && areaLabel(concert.area), venueName].filter(Boolean).join(' · ')}</span>
                    </li>
                )}
            </ul>
        </header>
    )
}

function VenueSection({ name, address }) {
    return (
        <section aria-label="공연장">
            <SectionHeader title="공연장" />
            <div className="border-y border-mb-border py-3.5">
                <p className="text-title font-semibold text-mb-text">{name}</p>
                {address && <p className="mt-0.5 text-sm text-mb-text-2">{address}</p>}
                <a
                    href={naverMapUrl(address || name)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mb-ext relative mt-2 inline-flex items-center gap-0.5 rounded text-sm font-semibold text-mb-text before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:underline"
                >
                    네이버 지도
                    <ArrowUpRight className="mb-ext-arrow h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">(새 창)</span>
                </a>
            </div>
        </section>
    )
}

export default function ConcertDetailPage() {
    const { kopisId } = useParams()
    const concert = useConcert(kopisId)
    const data = concert.data
    useDocumentTitle(data?.title ?? '공연')

    if (concert.state === 'notfound') return <NotFoundPage />

    const venueName = data?.venue?.name || data?.venueName
    const showTickets = data && data.status !== 'PAST'
    const showSetlists = data && data.status !== 'UPCOMING' && data.artists.length > 0
    // 상세를 아직 못 받은 공연은 장르처럼 있는 값만
    const info = data ? [
        { label: '공연 시간', value: data.scheduleText },
        { label: '관람 연령', value: data.ageLimit },
        { label: '러닝타임', value: data.runtime },
        { label: '가격', value: data.priceText },
        { label: '출연진', value: data.castText },
        { label: '제작진', value: data.crewText },
        { label: '기획·제작', value: data.producerText },
        { label: '장르', value: data.genreName },
    ].filter((item) => item.value) : []
    const setlists = showSetlists && <ConcertSetlists kopisId={data.kopisId} />

    const side = data && (
        <aside key="side" aria-label="예매와 공연장" className="space-y-10 lg:col-start-2 lg:row-start-1">
            {showTickets && (
                <section aria-label="예매처">
                    <SectionHeader title="예매처" />
                    <TicketLinks links={data.ticketLinks} />
                </section>
            )}
            {venueName && <VenueSection name={venueName} address={data.venue?.address} />}
        </aside>
    )
    const main = data && (
        <div key="main" className="min-w-0 space-y-12 lg:col-start-1 lg:row-start-1">
            {/* 끝난 공연에서는 부른 곡이 먼저 궁금한 것이라 세트리스트를 위로 */}
            {data.status === 'PAST' && setlists}
            {info.length > 0 && (
                <section aria-label="공연 정보">
                    <SectionHeader title="공연 정보" />
                    <ConcertMeta items={info} />
                </section>
            )}
            {data.status !== 'PAST' && setlists}
        </div>
    )

    return (
        <div className="mx-auto max-w-[1200px] px-5 pb-8 md:px-10 md:pb-16">
            <div className="flex min-h-14 items-center pt-1">
                <BackButton to="/concerts" label="공연" />
            </div>

            <div className="mt-2 md:mt-3">
                {concert.state === 'loading' && <DetailSkeleton />}
                {concert.state === 'error' && (
                    <EmptyState
                        titleAs="h1"
                        role="alert"
                        title="공연 정보를 불러오지 못했습니다"
                        description="잠시 후 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={concert.retry}
                    />
                )}

                {data && (
                    <div className="mb-fade-in">
                        <ConcertHeader concert={data} venueName={venueName} />

                        {/* 예매할 수 있으면 휴대폰에서 예매처가 공연 정보보다 먼저 */}
                        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-12 md:mt-14 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
                            {showTickets ? [side, main] : [main, side]}
                        </div>
                    </div>
                )}
            </div>

            <KopisCredit text={data?.attribution || undefined} className="mt-12" />
        </div>
    )
}
