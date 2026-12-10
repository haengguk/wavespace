import { LoaderCircle, Pause, Play } from 'lucide-react'
import NowPlayingBars from './NowPlayingBars'

// 미리듣기 공용 재생 단추.
// variant "subtle": 카드·트랙 행용 원형 테두리 버튼(가상 44px 터치 영역)
// variant "pill": 곡·앨범 히어로 메타데이터 아래 알약형 미리듣기 버튼(가상 44px 터치 높이)
// 이름(미리듣기↔일시정지)이 재생 상태를 알리므로 aria-pressed는 쓰지 않음. 플레이어 바 재생 단추와 같은 방식, 상태 이중 낭독 방지
// data-playing은 바깥에서 재생 중인 단추를 골라 숨기지 않도록 하는 표식
export default function PlayButton({
    playing = false,
    loaded = false,
    loading = false,
    disabled = false,
    ariaDisabled = false,
    variant = 'subtle',
    label,
    onClick,
    onPointerEnter,
    onFocus,
    title,
    'aria-label': ariaLabel,
    className = '',
    ref,
}) {
    const pill = variant === 'pill'
    const base = pill
        ? `group/play mb-play-btn relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-[''] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${playing ? 'border-mb-accent bg-mb-accent text-white hover:bg-mb-accent-hover' : loaded ? 'border-mb-accent/60 bg-mb-accent-soft text-mb-accent-text hover:bg-mb-accent hover:text-white' : 'border-mb-border bg-mb-surface text-mb-text hover:border-mb-accent/50 hover:bg-mb-accent-soft hover:text-mb-accent-text'}`
        : `group/play mb-play-btn relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border before:absolute before:-inset-1 before:content-[''] focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:opacity-40 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${playing ? 'border-mb-accent bg-mb-accent text-white hover:bg-mb-accent-hover' : loaded ? 'border-mb-accent/50 bg-mb-accent-soft text-mb-accent-text hover:bg-mb-accent hover:text-white' : 'border-mb-border/80 bg-mb-surface text-mb-text hover:border-mb-accent/50 hover:bg-mb-accent-soft hover:text-mb-accent-text'}`

    const iconKey = loading ? 'loading' : playing ? 'playing' : 'idle'

    return (
        <button
            ref={ref}
            type="button"
            onClick={onClick}
            onPointerEnter={onPointerEnter}
            onFocus={onFocus}
            disabled={disabled}
            aria-disabled={ariaDisabled || undefined}
            aria-label={ariaLabel}
            title={title}
            data-playing={playing || undefined}
            className={`${base} ${className}`}
        >
            <span key={iconKey} className="mb-play-swap flex h-4 w-4 items-center justify-center">
                {loading ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : playing ? (
                    <>
                        <NowPlayingBars className="group-hover/play:hidden" />
                        <Pause className="hidden h-4 w-4 fill-current group-hover/play:block" aria-hidden="true" />
                    </>
                ) : (
                    <Play className={`ml-0.5 h-3.5 w-3.5 fill-current ${pill && !loaded ? 'text-mb-accent-text' : ''}`} aria-hidden="true" />
                )}
            </span>
            {pill && label && <span>{label}</span>}
        </button>
    )
}
