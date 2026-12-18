import { LoaderCircle, Pause, Play } from 'lucide-react'
import { usePlayerBuffering } from '../../context/playerState'
import NowPlayingBars from './NowPlayingBars'

// 미리듣기 공용 재생 단추.
// variant "subtle": 카드·트랙 행용 원형 테두리 버튼(가상 44px 터치 영역)
// variant "round": 피드의 곡·앨범 행 오른쪽 44px 원형 버튼. subtle과 같은 모양에 크기만 키움
// variant "pill": 곡·앨범 히어로 메타데이터 아래 알약형 미리듣기 버튼(가상 44px 터치 높이)
// variant "cover": 목록 커버(44px) 위를 덮는 단추. 마우스는 줄(.group)에 올리거나 초점·재생 중일 때 반투명 검정 막과 함께,
//   터치 기기는 커버를 가리지 않도록 막 없이 작은 원만 늘 보임. 초점은 막이 없는 흰 커버에서도 보이도록 흰 선 바깥에 검정 선을 겹침
// solid: 멈춰 있을 때도 검정(커뮤니티 첨부 곡)
// 이름(미리듣기↔일시정지)이 재생 상태를 알리므로 aria-pressed는 쓰지 않음. 플레이어 바 재생 단추와 같은 방식, 상태 이중 낭독 방지
// data-playing은 바깥에서 재생 중인 단추를 골라 숨기지 않도록 하는 표식
export default function PlayButton({
    playing = false,
    loaded = false,
    loading = false,
    disabled = false,
    ariaDisabled = false,
    variant = 'subtle',
    solid = false,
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
    const cover = variant === 'cover'
    const round = variant === 'round'
    // 경계선 없이 채움만. 재생 중은 검정, 플레이어에 올라 멈춘 곡은 한 단계 진한 채움
    const tone = playing || solid
        ? 'bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover'
        : loaded
            ? 'bg-mb-surface-3 text-mb-text hover:bg-mb-accent hover:text-mb-accent-ink'
            : 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3'
    const base = cover
        ? `group/play absolute inset-0 z-10 flex items-center justify-center rounded-md text-white transition-opacity duration-150 focus-visible:opacity-100 focus-visible:outline-white focus-visible:outline-offset-[-2px] focus-visible:shadow-[0_0_0_2px_var(--mb-accent)] group-hover:opacity-100 aria-disabled:hidden [@media(hover:hover)_and_(pointer:fine)]:bg-black/50 ${playing ? 'bg-black/50' : '[@media(hover:hover)_and_(pointer:fine)]:opacity-0'}`
        : pill
        ? `group/play mb-play-btn relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold before:absolute before:-inset-y-0.5 before:inset-x-0 before:content-[''] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${tone}`
        : `group/play mb-play-btn relative flex shrink-0 items-center justify-center rounded-full ${round ? 'h-11 w-11' : "h-9 w-9 before:absolute before:-inset-1 before:content-['']"} focus-visible:outline-offset-[-2px] disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 ${tone}`

    // 소리가 아직 안 온 곡은 파형 대신 회전 원. 이름은 그대로라 누르면 일시정지
    const buffering = usePlayerBuffering() && playing
    const waiting = loading || buffering
    const iconKey = waiting ? 'loading' : playing ? 'playing' : 'idle'

    return (
        <button
            ref={ref}
            type="button"
            onClick={onClick}
            onPointerEnter={onPointerEnter}
            onFocus={onFocus}
            disabled={disabled}
            aria-disabled={ariaDisabled || undefined}
            aria-busy={waiting || undefined}
            aria-label={ariaLabel}
            title={title}
            data-playing={playing || undefined}
            className={`${base} ${className}`}
        >
            <span key={iconKey} className={`mb-play-swap flex items-center justify-center ${cover ? 'h-6 w-6 rounded-full bg-black/60 [@media(hover:hover)_and_(pointer:fine)]:bg-transparent' : 'h-4 w-4'}`}>
                {waiting ? (
                    <LoaderCircle className={`h-4 w-4 animate-spin ${buffering ? 'motion-reduce:!animate-none' : ''}`} aria-hidden="true" />
                ) : playing ? (
                    <>
                        <NowPlayingBars className="group-hover/play:hidden" />
                        <Pause className="hidden h-4 w-4 fill-current group-hover/play:block" aria-hidden="true" />
                    </>
                ) : (
                    <Play className={`ml-0.5 fill-current ${cover ? 'h-3 w-3 [@media(hover:hover)_and_(pointer:fine)]:h-4 [@media(hover:hover)_and_(pointer:fine)]:w-4' : round ? 'h-4 w-4' : 'h-3.5 w-3.5'}`} aria-hidden="true" />
                )}
            </span>
            {pill && label && <span>{label}</span>}
        </button>
    )
}
