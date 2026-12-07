import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pause, Play, Repeat, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react'
import { CoverArt, ErrorNotice, PreviewCredit } from '../ui'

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

// 화면 아래에 붙는 미리듣기 막대. 모바일은 진행선 + 재생·다음·닫기만, 데스크톱은 이전·탐색·반복·음량까지 표시
export default function PlayerBar({
    audioRef,
    item,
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
    onSeek,
    onToggleRepeat,
    onVolume,
    onToggleMute,
    onClose,
}) {
    const { current, duration } = usePlaybackTime(audioRef)
    const progress = duration > 0 ? Math.min(current / duration, 1) : 0

    // 방향키는 5초씩 이동, Home·End는 기본 동작 유지
    const handleSeekKey = (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        const delta = event.key === 'ArrowRight' ? KEY_SEEK_S : -KEY_SEEK_S
        onSeek(Math.min(Math.max(current + delta, 0), duration))
    }

    const silent = muted || volume === 0

    return (
        <div
            role="region"
            aria-label="미리듣기 플레이어"
            data-closing={closing || undefined}
            className="mb-player fixed inset-x-0 bottom-0 z-[45] border-t border-mb-border bg-mb-surface pb-[env(safe-area-inset-bottom)]"
        >
            <div aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-mb-border md:hidden">
                <div className="h-full origin-left bg-mb-accent" style={{ transform: `scaleX(${progress})` }} />
            </div>

            <div className="mx-auto grid h-16 max-w-[1200px] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-4 md:h-[72px] md:grid-cols-[minmax(0,1fr)_minmax(0,520px)_minmax(0,1fr)] md:gap-6 md:px-6">
                <div className="flex min-w-0 items-center gap-3">
                    <CoverArt src={item.cover} alt="" size={48} className="hidden sm:block" />
                    <CoverArt src={item.cover} alt="" size={40} className="sm:hidden" />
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

                <div className="flex min-w-0 flex-col items-center md:gap-0.5">
                    <div className="flex items-center gap-1">
                        <button type="button" onClick={onPrev} aria-label="이전 곡" className={`${ICON_BUTTON} hidden md:flex`}>
                            <SkipBack className="h-5 w-5 fill-current" aria-hidden="true" />
                        </button>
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
                        <button type="button" onClick={onNext} disabled={!hasNext} aria-label="다음 곡" className={ICON_BUTTON}>
                            <SkipForward className="h-5 w-5 fill-current" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="hidden w-full items-center gap-2 text-sm text-mb-text-2 md:flex">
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
                        onClick={onToggleRepeat}
                        aria-pressed={repeat}
                        aria-label="반복"
                        className={`${ICON_BUTTON} hidden md:flex ${repeat ? '!text-mb-accent-text' : ''}`}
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
    )
}
