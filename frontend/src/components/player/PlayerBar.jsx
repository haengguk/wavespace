import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronUp, ListMusic, LoaderCircle, Pause, Play, Repeat, SkipBack, SkipForward, Star, Volume2, VolumeX, X } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { Button, CoverArt, DialogShell, ErrorNotice, NowPlayingBars, PreviewCredit } from '../ui'

const ReviewDialog = lazy(() => import('../ui/ReviewDialog'))

const KEY_SEEK_S = 5

const formatTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds || 0))
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const ICON_BUTTON = 'mb-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

// 재생 위치는 timeupdate로 이 막대 안에서만 갱신해 앱 전체가 다시 그려지지 않게 함
function usePlaybackTime(audioRef) {
    const [time, setTime] = useState({ current: 0, duration: 0 })
    useEffect(() => {
        const audio = audioRef.current
        if (!audio) return undefined
        const update = () => setTime({
            current: audio.currentTime || 0,
            duration: Number.isFinite(audio.duration) ? audio.duration : 0,
        })
        const events = ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'emptied']
        events.forEach((type) => audio.addEventListener(type, update))
        return () => events.forEach((type) => audio.removeEventListener(type, update))
    }, [audioRef])
    return time
}

// 화면 아래에 붙는 미리듣기 막대. 모바일은 제목 가독성을 확보한 축소 바 + 확장 재생 시트, 데스크톱은 3열 풀 컨트롤 표시
export default function PlayerBar({
    audioRef,
    item,
    queue = [],
    index = 0,
    playing,
    hasNext,
    repeat,
    volume,
    muted,
    error,
    closing,
    onToggle,
    onPrev,
    onNext,
    onSelectIndex,
    onSeek,
    onToggleRepeat,
    onVolume,
    onToggleMute,
    onClose,
}) {
    const { user } = useAuth()
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()
    const { current, duration } = usePlaybackTime(audioRef)
    const progress = duration > 0 ? Math.min(current / duration, 1) : 0

    const [queueOpen, setQueueOpen] = useState(false)
    const [queueClosing, setQueueClosing] = useState(false)
    const [sheetOpen, setSheetOpen] = useState(false)
    const sheetRef = useRef(null)
    const queueWrapRef = useRef(null)
    const queueButtonRef = useRef(null)

    const closeQueue = () => {
        if (!queueOpen) return
        setQueueOpen(false)
        setQueueClosing(true)
    }

    useEffect(() => {
        if (!queueClosing) return undefined
        const timer = window.setTimeout(() => setQueueClosing(false), 140)
        return () => window.clearTimeout(timer)
    }, [queueClosing])

    const [ratingLoading, setRatingLoading] = useState(false)
    const [rateModal, setRateModal] = useState(null)
    const pendingToastRef = useRef('')

    // 방향키는 5초씩 이동, Home·End는 기본 동작 유지
    const handleSeekKey = (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const delta = event.key === 'ArrowRight' ? KEY_SEEK_S : -KEY_SEEK_S
        onSeek(Math.min(Math.max(current + delta, 0), duration))
    }

    // 데스크톱 재생 목록 팝오버는 바깥 클릭이나 Esc로 닫음
    useEffect(() => {
        if (!queueOpen) return undefined
        const close = (event) => {
            if (event.type === 'keydown' && event.key !== 'Escape') return
            if (event.type === 'keydown') queueButtonRef.current?.focus()
            if (event.type === 'mousedown' && queueWrapRef.current?.contains(event.target)) return
            setQueueOpen(false)
            setQueueClosing(true)
        }
        document.addEventListener('mousedown', close)
        document.addEventListener('keydown', close)
        return () => {
            document.removeEventListener('mousedown', close)
            document.removeEventListener('keydown', close)
        }
    }, [queueOpen])

    // 현재 재생 곡 평가 창 열기. 기존 리뷰가 있으면 수정 모드로 연결
    const openRateCurrent = async () => {
        if (!user) {
            setSheetOpen(false)
            navigate('/login', { state: { from: location } })
            return
        }
        if (ratingLoading || !item?.id) return
        setSheetOpen(false)
        setRatingLoading(true)
        let myReview = null
        let listenCount = 0
        try {
            const songRes = await api.get(`/api/songs/itunes/${item.id}`).catch((err) => {
                if (err.response?.status === 404) return null
                throw err
            })
            const songId = songRes?.data?.id
            if (songId) {
                const statusRes = await api.get(`/api/songs/${songId}/status`)
                myReview = statusRes.data?.myReview ?? null
                listenCount = statusRes.data?.listenCount ?? 0
            }
        } catch (fetchError) {
            logError('Failed to check review status from player', fetchError)
        } finally {
            setRatingLoading(false)
        }
        setRateModal({ item, myReview, listenCount })
    }

    const submitPlayerReview = async (rating, comment, listen, headline) => {
        if (!rateModal) return ''
        const { item: targetItem, myReview } = rateModal
        try {
            if (myReview) {
                await api.put(`/api/reviews/${myReview.id}`, { rating, headline, comment })
                pendingToastRef.current = '리뷰를 수정했습니다'
            } else {
                const listenFields = listen ? { listenedOn: listen.listenedOn, relisten: listen.relisten } : {}
                await api.post('/api/reviews', {
                    itunesTrackId: Number(targetItem.id),
                    title: targetItem.title,
                    artist: targetItem.artist,
                    imageUrl: targetItem.cover,
                    rating,
                    headline,
                    comment,
                    ...listenFields,
                })
                pendingToastRef.current = listen ? '리뷰를 등록하고 들은 기록에 남겼습니다' : '리뷰를 등록했습니다'
            }
        } catch (submitError) {
            logError('Player review submit failed', submitError)
            return submitError.response?.data?.message || '평가를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
        notifyReviewSaved()
        return ''
    }

    const silent = muted || volume === 0
    const hasQueue = queue.length > 1

    return (
        <>
            <div
                role="region"
                aria-label="미리듣기 플레이어"
                data-closing={closing || undefined}
                className="mb-player fixed inset-x-0 bottom-[var(--mb-bottom-nav-h)] z-[45] border-t border-mb-border bg-mb-surface pb-[var(--mb-player-safe-pb)]"
            >
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-mb-border md:hidden">
                    <div className="h-full origin-left bg-mb-accent" style={{ transform: `scaleX(${progress})` }} />
                </div>

                {/* 모바일 축소 바: 곡 제목이 압착되지 않도록 좌측 정보 영역을 넓히고 누르면 재생 시트 확장 */}
                <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-3 md:hidden">
                    <button
                        type="button"
                        onClick={() => setSheetOpen(true)}
                        aria-haspopup="dialog"
                        aria-label={`${item.title} 플레이어 펼치기`}
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 text-left focus-visible:outline-offset-[-2px]"
                    >
                        <CoverArt src={item.cover} alt="" size={40} className="shrink-0" />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-title font-semibold leading-5 text-mb-text">{item.title}</span>
                            {error ? (
                                <ErrorNotice className="truncate">{error}</ErrorNotice>
                            ) : (
                                <span className="block truncate text-sm leading-5 text-mb-text-2">{item.artist}</span>
                            )}
                        </span>
                        <ChevronUp className="h-4 w-4 shrink-0 text-mb-text-2" aria-hidden="true" />
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                        <button
                            type="button"
                            onClick={onToggle}
                            aria-label={playing ? '일시정지' : '재생'}
                            className="mb-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mb-accent text-white hover:bg-mb-accent-hover"
                        >
                            <span key={playing ? 'pause' : 'play'} className="mb-pop flex">
                                {playing
                                    ? <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                                    : <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />}
                            </span>
                        </button>
                        {hasNext && (
                            <button type="button" onClick={onNext} aria-label="다음 곡" className={ICON_BUTTON}>
                                <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
                            </button>
                        )}
                        <button type="button" onClick={onClose} aria-label="미리듣기 닫기" className={ICON_BUTTON}>
                            <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>
                </div>

                {/* 데스크톱 3열 플레이어 바 */}
                <div className="mx-auto hidden h-[84px] max-w-[1200px] grid-cols-[minmax(0,1fr)_minmax(0,520px)_minmax(0,1fr)] items-center gap-6 px-6 md:grid">
                    <div className="flex min-w-0 items-center gap-3">
                        <CoverArt src={item.cover} alt="" size={48} className="shrink-0" />
                        <div className="min-w-0">
                            <Link to={item.to} className="block truncate text-title font-semibold leading-5 text-mb-text hover:underline">
                                {item.title}
                            </Link>
                            {error ? (
                                <ErrorNotice className="truncate">{error}</ErrorNotice>
                            ) : (
                                <p className="truncate text-sm leading-5 text-mb-text-2">{item.artist}</p>
                            )}
                            <PreviewCredit className="hidden truncate leading-[1.125rem] lg:block" />
                        </div>
                    </div>

                    <div className="flex min-w-0 flex-col items-center gap-1 py-1">
                        <div className="flex items-center gap-1">
                            <button type="button" onClick={onPrev} aria-label="이전 곡" className={`${ICON_BUTTON} md:h-10 md:w-10`}>
                                <SkipBack className="h-5 w-5 fill-current" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={onToggle}
                                aria-label={playing ? '일시정지' : '재생'}
                                className="mb-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mb-accent text-white hover:bg-mb-accent-hover"
                            >
                                <span key={playing ? 'pause' : 'play'} className="mb-pop flex">
                                    {playing
                                        ? <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                                        : <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />}
                                </span>
                            </button>
                            <button type="button" onClick={onNext} disabled={!hasNext} aria-label="다음 곡" className={`${ICON_BUTTON} md:h-10 md:w-10`}>
                                <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
                            </button>
                        </div>
                        <div className="flex w-full items-center gap-2 text-sm text-mb-text-2">
                            <span className="w-10 shrink-0 text-right">{formatTime(current)}</span>
                            <input
                                type="range"
                                min={0}
                                max={duration || 0}
                                step="any"
                                value={Math.min(current, duration || 0)}
                                onChange={(event) => onSeek(Number(event.target.value))}
                                onKeyDown={handleSeekKey}
                                disabled={!duration}
                                aria-label="재생 위치"
                                aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
                                style={{ '--mb-range-fill': `${progress * 100}%` }}
                                className="mb-range min-w-0 flex-1"
                            />
                            <span className="w-10 shrink-0">{formatTime(duration)}</span>
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-1">
                        <button
                            type="button"
                            onClick={openRateCurrent}
                            disabled={ratingLoading}
                            aria-label="이 곡 평가하기"
                            title="이 곡 평가하기"
                            className={ICON_BUTTON}
                        >
                            {ratingLoading
                                ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
                                : <Star className="h-5 w-5" aria-hidden="true" />}
                        </button>

                        {hasQueue && (
                            <div ref={queueWrapRef} className="relative">
                                <button
                                    ref={queueButtonRef}
                                    type="button"
                                    onClick={() => {
                                        if (queueOpen) closeQueue()
                                        else {
                                            setQueueClosing(false)
                                            setQueueOpen(true)
                                        }
                                    }}
                                    aria-expanded={queueOpen}
                                    aria-controls={queueOpen ? 'player-queue' : undefined}
                                    aria-label={`재생 목록 (${index + 1}/${queue.length})`}
                                    title="재생 목록"
                                    className={`${ICON_BUTTON} ${queueOpen ? '!bg-mb-accent-soft !text-mb-accent-text' : ''}`}
                                >
                                    <ListMusic className="h-5 w-5" aria-hidden="true" />
                                </button>
                                {(queueOpen || queueClosing) && (
                                    <div
                                        id="player-queue"
                                        role="region"
                                        aria-label="재생 목록"
                                        data-state={queueOpen ? 'open' : 'closed'}
                                        onAnimationEnd={(event) => { if (!queueOpen && event.target === event.currentTarget) setQueueClosing(false) }}
                                        className="mb-menu-pop mb-menu-pop-up absolute bottom-full right-0 z-10 mb-3 flex w-[min(360px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface data-[state=closed]:pointer-events-none"
                                    >
                                        <div className="flex items-center justify-between border-b border-mb-border px-4 py-2.5">
                                            <p className="text-title font-semibold text-mb-text">재생 목록</p>
                                            <span className="text-sm tabular-nums text-mb-text-2">{index + 1} / {queue.length}</span>
                                        </div>
                                        <ol className="max-h-[min(340px,calc(100dvh-160px))] divide-y divide-mb-border/60 overflow-y-auto overscroll-contain">
                                            {queue.map((track, trackIndex) => {
                                                const active = trackIndex === index
                                                return (
                                                    <li key={`${track.id}-${trackIndex}`}>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                onSelectIndex?.(trackIndex)
                                                                closeQueue()
                                                            }}
                                                            aria-current={active ? 'true' : undefined}
                                                            className={`flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left transition-colors ${active ? 'bg-mb-accent-soft text-mb-accent-text' : 'hover:bg-mb-surface-2'}`}
                                                        >
                                                            <span className="flex w-5 shrink-0 items-center justify-center text-sm tabular-nums text-mb-text-2">
                                                                {active && playing ? <NowPlayingBars className="h-3.5 text-mb-accent-text" /> : trackIndex + 1}
                                                            </span>
                                                            <CoverArt src={track.cover} alt="" size={36} className="shrink-0" />
                                                            <span className="min-w-0 flex-1">
                                                                <span className={`block truncate text-body font-semibold ${active ? 'text-mb-accent-text' : 'text-mb-text'}`}>
                                                                    {track.title}
                                                                </span>
                                                                <span className="block truncate text-sm text-mb-text-2">{track.artist}</span>
                                                            </span>
                                                        </button>
                                                    </li>
                                                )
                                            })}
                                        </ol>
                                    </div>
                                )}
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={onToggleRepeat}
                            aria-pressed={repeat}
                            aria-label="반복"
                            className={`${ICON_BUTTON} ${repeat ? '!text-mb-accent-text' : ''}`}
                        >
                            <Repeat className="h-5 w-5" aria-hidden="true" />
                        </button>
                        <div className="hidden items-center [@media(hover:hover)]:md:flex">
                            <button
                                type="button"
                                onClick={onToggleMute}
                                aria-pressed={silent}
                                aria-label="음소거"
                                className={ICON_BUTTON}
                            >
                                {silent ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
                            </button>
                            <input
                                type="range"
                                min={0}
                                max={1}
                                step={0.05}
                                value={silent ? 0 : volume}
                                onChange={(event) => onVolume(Number(event.target.value))}
                                aria-label="음량"
                                aria-valuetext={`${Math.round((silent ? 0 : volume) * 100)}%`}
                                style={{ '--mb-range-fill': `${(silent ? 0 : volume) * 100}%` }}
                                className="mb-range w-24"
                            />
                        </div>
                        <button type="button" onClick={onClose} aria-label="미리듣기 닫기" className={ICON_BUTTON}>
                            <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </div>

            {sheetOpen && (
                <DialogShell
                    ref={sheetRef}
                    variant="sheet"
                    sizeClass="w-[min(480px,calc(100%-32px))]"
                    onClose={() => setSheetOpen(false)}
                    aria-labelledby="player-sheet-title"
                >
                    <div className="flex max-h-[85dvh] flex-col">
                        <div className="flex items-start gap-3 px-5 pb-3 pt-4">
                            <CoverArt src={item.cover?.replace('100x100', '300x300')} alt="" size={68} className="shrink-0" />
                            <div className="min-w-0 flex-1">
                                <Link
                                    id="player-sheet-title"
                                    to={item.to}
                                    onClick={() => setSheetOpen(false)}
                                    className="block truncate text-lead font-bold text-mb-text hover:underline"
                                >
                                    {item.title}
                                </Link>
                                <p className="mt-0.5 truncate text-body text-mb-text-2">{item.artist}</p>
                                <PreviewCredit className="mt-1" />
                            </div>
                            <button
                                type="button"
                                onClick={() => sheetRef.current?.close()}
                                aria-label="플레이어 닫기"
                                className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                            >
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>

                        {error && (
                            <div className="px-5">
                                <ErrorNotice>{error}</ErrorNotice>
                            </div>
                        )}

                        <div className="px-5 py-2">
                            <input
                                type="range"
                                min={0}
                                max={duration || 0}
                                step="any"
                                value={Math.min(current, duration || 0)}
                                onChange={(event) => onSeek(Number(event.target.value))}
                                onKeyDown={handleSeekKey}
                                disabled={!duration}
                                aria-label="재생 위치"
                                aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
                                style={{ '--mb-range-fill': `${progress * 100}%` }}
                                className="mb-range w-full"
                            />
                            <div className="-mt-1 flex justify-between text-sm tabular-nums text-mb-text-2">
                                <span>{formatTime(current)}</span>
                                <span>{formatTime(duration)}</span>
                            </div>

                            <div className="mt-2 flex items-center justify-center gap-3">
                                <button
                                    type="button"
                                    onClick={onToggleRepeat}
                                    aria-pressed={repeat}
                                    aria-label="반복"
                                    className={`${ICON_BUTTON} ${repeat ? '!bg-mb-accent-soft !text-mb-accent-text' : ''}`}
                                >
                                    <Repeat className="h-5 w-5" aria-hidden="true" />
                                </button>
                                <button type="button" onClick={onPrev} aria-label="이전 곡" className={ICON_BUTTON}>
                                    <SkipBack className="h-5 w-5 fill-current" aria-hidden="true" />
                                </button>
                                <button
                                    type="button"
                                    onClick={onToggle}
                                    aria-label={playing ? '일시정지' : '재생'}
                                    className="mb-press flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mb-accent text-white hover:bg-mb-accent-hover"
                                >
                                    <span key={playing ? 'pause' : 'play'} className="mb-pop flex">
                                        {playing
                                            ? <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                                            : <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />}
                                    </span>
                                </button>
                                <button type="button" onClick={onNext} disabled={!hasNext} aria-label="다음 곡" className={ICON_BUTTON}>
                                    <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
                                </button>
                                <span className="h-11 w-11 shrink-0" aria-hidden="true" />
                            </div>

                            <div className="mt-4 flex gap-2">
                                <Button variant="primary" onClick={openRateCurrent} loading={ratingLoading} className="flex-1">
                                    <Star className="h-4 w-4" aria-hidden="true" />
                                    이 곡 평가하기
                                </Button>
                                <Button variant="secondary" to={item.to} onClick={() => setSheetOpen(false)}>
                                    곡 정보
                                </Button>
                            </div>
                        </div>

                        {hasQueue && (
                            <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-mb-border">
                                <div className="flex items-center justify-between px-5 py-2.5">
                                    <p className="text-title font-semibold text-mb-text">재생 목록</p>
                                    <span className="text-sm tabular-nums text-mb-text-2">{index + 1} / {queue.length}</span>
                                </div>
                                <ol className="min-h-0 flex-1 divide-y divide-mb-border/60 overflow-y-auto overscroll-contain pb-2">
                                    {queue.map((track, trackIndex) => {
                                        const active = trackIndex === index
                                        return (
                                            <li key={`${track.id}-${trackIndex}`}>
                                                <button
                                                    type="button"
                                                    onClick={() => onSelectIndex?.(trackIndex)}
                                                    aria-current={active ? 'true' : undefined}
                                                    className={`flex min-h-12 w-full items-center gap-3 px-5 py-2 text-left transition-colors ${active ? 'bg-mb-accent-soft text-mb-accent-text' : 'hover:bg-mb-surface-2'}`}
                                                >
                                                    <span className="flex w-5 shrink-0 items-center justify-center text-sm tabular-nums text-mb-text-2">
                                                        {active && playing ? <NowPlayingBars className="h-3.5 text-mb-accent-text" /> : trackIndex + 1}
                                                    </span>
                                                    <CoverArt src={track.cover} alt="" size={36} className="shrink-0" />
                                                    <span className="min-w-0 flex-1">
                                                        <span className={`block truncate text-body font-semibold ${active ? 'text-mb-accent-text' : 'text-mb-text'}`}>
                                                            {track.title}
                                                        </span>
                                                        <span className="block truncate text-sm text-mb-text-2">{track.artist}</span>
                                                    </span>
                                                </button>
                                            </li>
                                        )
                                    })}
                                </ol>
                            </div>
                        )}
                    </div>
                </DialogShell>
            )}

            {rateModal && (
                <Suspense fallback={null}>
                    <ReviewDialog
                        key={`${rateModal.item.id}-${rateModal.myReview?.id ?? 'new'}`}
                        title={rateModal.myReview ? '평가 수정' : '평가 남기기'}
                        submitLabel={rateModal.myReview ? '저장' : '평가 등록'}
                        initialRating={Number(rateModal.myReview?.rating) || 0}
                        initialHeadline={rateModal.myReview?.headline || ''}
                        initialComment={rateModal.myReview?.comment || ''}
                        listenOption={rateModal.myReview ? null : { defaultRelisten: rateModal.listenCount > 0 }}
                        target={{
                            title: rateModal.item.title,
                            sub: [rateModal.item.artist, '곡'].filter(Boolean).join(' · '),
                            cover: rateModal.item.cover?.replace('100x100', '300x300'),
                        }}
                        onSubmit={submitPlayerReview}
                        onClose={() => {
                            setRateModal(null)
                            if (pendingToastRef.current) {
                                toast(pendingToastRef.current)
                                pendingToastRef.current = ''
                            }
                        }}
                    />
                </Suspense>
            )}
        </>
    )
}
