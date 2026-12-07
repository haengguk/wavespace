import { useState } from 'react'
import { LoaderCircle, Pause, Play } from 'lucide-react'
import { usePlayer } from '../../context/playerState'
import { logError } from '../../utils/logError'
import { cachedPreview, loadPreview } from '../../utils/reviewPreview'
import NowPlayingBars from '../ui/NowPlayingBars'

// 카드 안 재생 단추. 재생은 앱 전역 플레이어 하나가 맡아 다른 카드를 누르면 앞 곡은 멈춤.
// iOS Safari는 클릭 처리 안에서 바로 시작한 재생만 허용하므로 포인터를 올리거나 포커스하면 미리 조회
export default function PreviewButton({ target, title, className = '' }) {
    const player = usePlayer()
    const [item, setItem] = useState(() => cachedPreview(target))
    const [loading, setLoading] = useState(false)

    const unavailable = item === null
    const current = Boolean(item) && player.isCurrent(item.id)
    const playing = current && player.playing

    const prefetch = () => {
        if (item !== undefined) return
        loadPreview(target).then(setItem).catch(() => {})
    }

    const start = (next) => {
        if (player.isCurrent(next.id)) player.toggle()
        else player.play([next])
    }

    const handleClick = async (event) => {
        event.stopPropagation()
        if (unavailable || loading) return
        if (item) {
            start(item)
            return
        }
        setLoading(true)
        try {
            const next = await loadPreview(target)
            setItem(next)
            if (next) start(next)
        } catch (error) {
            logError('미리듣기를 불러오지 못했습니다.', error)
        } finally {
            setLoading(false)
        }
    }

    const label = unavailable ? `${title} 미리듣기 없음` : playing ? `${title} 미리듣기 일시정지` : `${title} 미리듣기`

    return (
        <button
            type="button"
            onClick={handleClick}
            onPointerEnter={prefetch}
            onFocus={prefetch}
            aria-disabled={unavailable || undefined}
            aria-label={label}
            title={unavailable ? '미리듣기 없음' : undefined}
            className={`group/play mb-press relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-mb-surface-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent ${current ? 'text-mb-accent-text' : 'text-mb-text-2 hover:text-mb-text'} ${className}`}
        >
            {loading ? (
                <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : playing ? (
                <>
                    <NowPlayingBars className="group-hover/play:hidden" />
                    <Pause className="hidden h-4 w-4 fill-current group-hover/play:block" aria-hidden="true" />
                </>
            ) : (
                <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
            )}
        </button>
    )
}
