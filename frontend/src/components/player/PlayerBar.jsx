import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ChevronUp, CircleAlert, ListMusic, LoaderCircle, Pause, Play, Repeat, SkipBack, SkipForward, Star, Volume2, VolumeX, X } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { usePlayerProgress } from '../../context/playerState'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { reviewSavedMessage } from '../../utils/reviewMessages'
import { hasReviewText } from '../../utils/reviewText'
import { useDockGlass } from '../layout/coverHeadStore'
import { Button, CoverArt, DialogShell, ErrorNotice, NowPlayingBars, PreviewCredit, Tooltip } from '../ui'

const ReviewDialog = lazy(() => import('../ui/ReviewDialog'))

const KEY_SEEK_S = 5

const formatTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds || 0))
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const ICON_BUTTON = 'mb-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'

// 360px 폭 축소 막대에 잘리지 않고 들어가는 길이(그보다 좁으면 두 줄). 온전한 문장은 펼친 시트와 낭독기가 전함
const SHORT_ERROR = '재생하지 못했습니다'
const SLOW_NOTICE = '불러오는 중입니다'

// 글자 없는 단추. 막대가 화면 아래에 붙어 있어 이름표는 위로
function IconButton({ label, align, className = '', children, ...rest }) {
    return (
        <Tooltip label={label} side="top" align={align}>
            <button type="button" aria-label={label} className={`${ICON_BUTTON} ${className}`} {...rest}>
                {children}
            </button>
        </Tooltip>
    )
}

// 소리를 기다리는 동안은 아이콘 자리만 회전 원(줄인 모션에서는 멈춘 원). 단추 이름은 그대로라 누르면 일시정지
function ToggleIcon({ playing, buffering }) {
    const icon = !playing ? 'play' : buffering ? 'loading' : 'pause'
    return (
        <span key={icon} className="mb-pop flex">
            {icon === 'play' && <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />}
            {icon === 'loading' && <LoaderCircle className="h-5 w-5 animate-spin motion-reduce:!animate-none" aria-hidden="true" />}
            {icon === 'pause' && <Pause className="h-5 w-5 fill-current" aria-hidden="true" />}
        </span>
    )
}

// 방향키는 5초씩 이동, Home·End는 기본 동작 유지
const handleSeekKey = (event, current, duration, onSeek) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const delta = event.key === 'ArrowRight' ? KEY_SEEK_S : -KEY_SEEK_S
    onSeek(Math.min(Math.max(current + delta, 0), duration))
}

// 재생 위치 구독을 말단 컴포넌트로 분리해 재생 중 PlayerBar 전체가 4Hz로 리렌더링되는 현상 차단
function MobileTopProgress() {
    const { current, duration } = usePlayerProgress()
    const progress = duration > 0 ? Math.min(current / duration, 1) : 0
    return (
        <div aria-hidden="true" className="mb-player-progress absolute inset-x-0 top-0 h-0.5 bg-mb-border lg:hidden">
            <div className="h-full origin-left bg-mb-accent" style={{ transform: `scaleX(${progress})` }} />
        </div>
    )
}

function DesktopSeekBar({ onSeek }) {
    const { current, duration } = usePlayerProgress()
    const progress = duration > 0 ? Math.min(current / duration, 1) : 0
    return (
        <div className="flex w-full items-center gap-2 text-sm text-mb-text-2">
            <span className="w-10 shrink-0 text-right">{formatTime(current)}</span>
            <input
                type="range"
                min={0}
                max={duration || 0}
                step="any"
                value={Math.min(current, duration || 0)}
                onChange={(event) => onSeek(Number(event.target.value))}
                onKeyDown={(event) => handleSeekKey(event, current, duration, onSeek)}
                disabled={!duration}
                aria-label="재생 위치"
                aria-valuetext={`${formatTime(current)} / ${formatTime(duration)}`}
                style={{ '--mb-range-fill': `${progress * 100}%` }}
                className="mb-range min-w-0 flex-1"
            />
            <span className="w-10 shrink-0">{formatTime(duration)}</span>
        </div>
    )
}

function SheetSeekBar({ onSeek }) {
    const { current, duration } = usePlayerProgress()
    const progress = duration > 0 ? Math.min(current / duration, 1) : 0
    return (
        <>
            <input
                type="range"
                min={0}
                max={duration || 0}
                step="any"
                value={Math.min(current, duration || 0)}
                onChange={(event) => onSeek(Number(event.target.value))}
                onKeyDown={(event) => handleSeekKey(event, current, duration, onSeek)}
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
        </>
    )
}

// 화면 아래에 붙는 미리듣기 막대. 모바일은 제목 가독성을 확보한 축소 바 + 확장 재생 시트, 데스크톱은 3열 풀 컨트롤 표시
export default function PlayerBar({
    item,
    queue = [],
    index = 0,
    playing,
    buffering = false,
    slow = false,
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
    const glass = useDockGlass()
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()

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

    // 현재 재생 곡 평가 창 열기. 기존 리뷰가 있으면 수정 모드로 연결.
    // 조회 중에는 시트를 열어 둔 채 단추에 로딩 표시, 조회 실패 시 새 평가로 열면 기존 리뷰와 중복되므로 창을 열지 않음
    const openRateCurrent = async () => {
        if (!user) {
            setSheetOpen(false)
            navigate('/login', { state: { from: location } })
            return
        }
        if (ratingLoading || !item?.id) return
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
            toast('평가 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
            return
        } finally {
            setRatingLoading(false)
        }
        setSheetOpen(false)
        setRateModal({ item, myReview, listenCount })
    }

    const submitPlayerReview = async (rating, comment, listen, headline) => {
        if (!rateModal) return ''
        const { item: targetItem, myReview } = rateModal
        try {
            if (myReview) {
                await api.put(`/api/reviews/${myReview.id}`, { rating, headline, comment })
                pendingToastRef.current = reviewSavedMessage({ edited: true, withText: hasReviewText({ headline, comment }) })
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
                pendingToastRef.current = reviewSavedMessage({ listened: Boolean(listen), withText: hasReviewText({ headline, comment }) })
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
    const slowNotice = slow && !error ? SLOW_NOTICE : ''

    return (
        <>
            {/* mb-dock-glass는 하단 탭 위에 떠 있는 동안만 mb-glass를 대신함(index.css) */}
            <div
                role="region"
                aria-label="미리듣기 플레이어"
                data-closing={closing || undefined}
                {...glass}
                className="mb-player mb-dock-glass fixed inset-x-0 bottom-[var(--mb-bottom-nav-h)] z-[45] mb-glass border-t border-mb-border pb-[var(--mb-player-safe-pb)]"
            >
                <MobileTopProgress />
                {/* 시트가 열리면 막대가 낭독기에서 빠지므로 시트 안에도 같은 자리를 둠 */}
                <p role="status" className="sr-only">{slowNotice}</p>

                {/* 모바일 축소 바: 곡 제목이 압착되지 않도록 좌측 정보 영역을 넓히고 누르면 재생 시트 확장 */}
                <div className="mb-player-row mx-auto flex h-14 max-w-[1200px] items-center gap-2 pl-3 pr-2 lg:hidden">
                    <button
                        type="button"
                        onClick={() => setSheetOpen(true)}
                        aria-haspopup="dialog"
                        aria-label={`${[item.title, item.artist].filter(Boolean).join(' ')}, 플레이어 펼치기`}
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 text-left focus-visible:outline-offset-[-2px]"
                    >
                        {error && (
                            <span className="mb-player-alert hidden h-10 w-10 shrink-0 items-center justify-center text-mb-danger">
                                <CircleAlert className="h-6 w-6" aria-hidden="true" />
                            </span>
                        )}
                        <CoverArt src={item.cover} alt="" size={40} className="shrink-0" />
                        <span className="mb-player-info min-w-0 flex-1">
                            <span className="block truncate text-title font-semibold leading-5 text-mb-text">{item.title}</span>
                            {error ? (
                                <span className="mb-fade-in block truncate text-sm font-medium leading-5 text-mb-danger max-[359px]:whitespace-normal max-[359px]:leading-4">{SHORT_ERROR}</span>
                            ) : slowNotice ? (
                                <span className="mb-fade-in block truncate text-sm leading-5 text-mb-text-2 max-[359px]:whitespace-normal max-[359px]:leading-4">{slowNotice}</span>
                            ) : (
                                <span className="block truncate text-sm leading-5 text-mb-text-2">{item.artist}</span>
                            )}
                        </span>
                        {/* 360px 폭에서 문구가 잘리지 않도록 화살표 자리까지 사용 */}
                        <ChevronUp className={`mb-player-more h-4 w-4 shrink-0 text-mb-text-2 ${slowNotice ? 'max-[374px]:hidden' : ''}`} aria-hidden="true" />
                    </button>
                    {error && <p role="alert" className="sr-only">{error}</p>}

                    <div className="flex shrink-0 items-center gap-0.5">
                        <button
                            type="button"
                            onClick={onToggle}
                            aria-label={playing ? '일시정지' : '재생'}
                            className="mb-player-toggle mb-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover"
                        >
                            <ToggleIcon playing={playing} buffering={buffering} />
                        </button>
                        {hasNext && (
                            <IconButton label="다음 곡" onClick={onNext} className="mb-player-next">
                                <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
                            </IconButton>
                        )}
                        <IconButton label="미리듣기 닫기" align="end" onClick={onClose} className="mb-player-close">
                            <X className="h-5 w-5" aria-hidden="true" />
                        </IconButton>
                    </div>
                </div>

                {/* 데스크톱 3열 플레이어 바. 오른쪽 열은 조작부 너비 아래로 줄지 않아 가운데 탐색 막대를 덮지 않음, 좁으면 제목 열이 줄어듦.
                    터치 기기는 가운데 열이 44px 단추 + 44px 탐색 막대 + 위아래 4px = 96px라 바 높이도 96px(index.css --mb-player-h와 같은 값) */}
                <div className="mx-auto hidden h-[84px] max-w-[1200px] grid-cols-[minmax(0,1fr)_minmax(240px,440px)_minmax(max-content,1fr)] items-center gap-6 px-6 lg:grid [@media(pointer:coarse)]:h-24">
                    <div className="flex min-w-0 items-center gap-3">
                        <CoverArt src={item.cover} alt="" size={48} className="shrink-0" />
                        <div className="min-w-0">
                            <Link to={item.to} className="block truncate text-title font-semibold leading-5 text-mb-text hover:underline">
                                {item.title}
                            </Link>
                            {error ? (
                                <ErrorNotice truncate>{error}</ErrorNotice>
                            ) : slowNotice ? (
                                <p aria-hidden="true" className="mb-fade-in truncate text-sm leading-5 text-mb-text-2">{slowNotice}</p>
                            ) : (
                                <p className="truncate text-sm leading-5 text-mb-text-2">{item.artist}</p>
                            )}
                            <PreviewCredit className="hidden truncate leading-[1.125rem] lg:block" />
                        </div>
                    </div>

                    <div className="flex min-w-0 flex-col items-center gap-1 py-1 [@media(pointer:coarse)]:gap-0">
                        <div className="flex items-center gap-1">
                            <IconButton label="이전 곡" onClick={onPrev} className="[@media(pointer:fine)]:h-10 [@media(pointer:fine)]:w-10">
                                <SkipBack className="h-5 w-5 fill-current" aria-hidden="true" />
                            </IconButton>
                            <button
                                type="button"
                                onClick={onToggle}
                                aria-label={playing ? '일시정지' : '재생'}
                                className="mb-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mb-accent text-white hover:bg-mb-accent-hover [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
                            >
                                <ToggleIcon playing={playing} buffering={buffering} />
                            </button>
                            <IconButton label="다음 곡" onClick={onNext} disabled={!hasNext} className="[@media(pointer:fine)]:h-10 [@media(pointer:fine)]:w-10">
                                <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
                            </IconButton>
                        </div>
                        <DesktopSeekBar onSeek={onSeek} />
                    </div>

                    <div className="flex items-center justify-end gap-1">
                        <button
                            type="button"
                            onClick={openRateCurrent}
                            disabled={ratingLoading}
                            aria-label="이 곡 평가하기"
                            title="이 곡 평가하기"
                            className="mb-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent"
                        >
                            {ratingLoading
                                ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                                : <Star className="h-4 w-4" aria-hidden="true" />}
                            <span>평가</span>
                        </button>

                        {hasQueue && (
                            <div ref={queueWrapRef} className="relative">
                                <Tooltip label="재생 목록" side="top" muted={queueOpen}>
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
                                        className={`${ICON_BUTTON} ${queueOpen ? '!bg-mb-accent-soft !text-mb-accent-text' : ''}`}
                                    >
                                        <ListMusic className="h-5 w-5" aria-hidden="true" />
                                    </button>
                                </Tooltip>
                                {(queueOpen || queueClosing) && (
                                    <div
                                        id="player-queue"
                                        role="region"
                                        aria-label="재생 목록"
                                        data-state={queueOpen ? 'open' : 'closed'}
                                        onAnimationEnd={(event) => { if (!queueOpen && event.target === event.currentTarget) setQueueClosing(false) }}
                                        className="mb-menu-pop mb-menu-pop-up absolute bottom-full right-0 z-10 mb-3 flex w-[min(360px,calc(100vw-32px))] flex-col overflow-hidden mb-float data-[state=closed]:pointer-events-none"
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

                        <IconButton label="반복" onClick={onToggleRepeat} aria-pressed={repeat} className={repeat ? '!text-mb-accent-text' : ''}>
                            <Repeat className="h-5 w-5" aria-hidden="true" />
                        </IconButton>
                        {/* 음량 막대는 1280px 이상에서만. 1024~1279px은 오른쪽 열을 줄여 제목 열 확보 */}
                        <div className="hidden items-center [@media(hover:hover)]:xl:flex">
                            <IconButton label="음소거" onClick={onToggleMute} aria-pressed={silent}>
                                {silent ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
                            </IconButton>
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
                        <IconButton label="미리듣기 닫기" align="end" onClick={onClose}>
                            <X className="h-5 w-5" aria-hidden="true" />
                        </IconButton>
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
                    {/* 낮은 화면은 목록 칸에 남는 높이가 없어 시트 전체를 스크롤 */}
                    <div className="flex max-h-[85dvh] flex-col [@media(max-height:500px)]:max-h-none">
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
                                {slowNotice
                                    ? <p aria-hidden="true" className="mb-fade-in mt-0.5 truncate text-body text-mb-text-2">{slowNotice}</p>
                                    : <p className="mt-0.5 truncate text-body text-mb-text-2">{item.artist}</p>}
                                <p role="status" className="sr-only">{slowNotice}</p>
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
                            <SheetSeekBar onSeek={onSeek} />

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
                                    <ToggleIcon playing={playing} buffering={buffering} />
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
                                <ol className="min-h-0 flex-1 divide-y divide-mb-border/60 overflow-y-auto overscroll-contain pb-2 [@media(max-height:500px)]:overflow-visible">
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
