import { LoaderCircle, Play } from 'lucide-react'
import Button from '../ui/Button'
import NowPlayingBars from '../ui/NowPlayingBars'
import usePreview from './usePreview'

// 색 머리 안의 '미리듣기' 선 버튼. 곡·앨범 상세의 머리와 같은 모양(48px).
// iconOnly는 좁은 화면에서 곡 이름 옆에 두는 44px 원형.
// 들을 수 없다고 확인되면 감춤. 초점을 받은 단추는 사라지면 초점을 잃으므로 벗어날 때 감춤
export default function HeadPreviewButton({ target, title, iconOnly = false, className = '' }) {
    const { unavailable, playing, loading, buttonProps } = usePreview(target, title, { immediate: true })
    let icon = <Play className="h-4 w-4 fill-current" aria-hidden="true" />
    if (loading) icon = <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
    else if (playing) icon = <NowPlayingBars />

    return (
        <Button
            {...buttonProps}
            variant="coverLine"
            size={iconOnly ? 'md' : 'lg'}
            aria-disabled={unavailable || undefined}
            className={`aria-disabled:cursor-not-allowed aria-disabled:opacity-50 [&[aria-disabled=true]:not(:focus)]:hidden ${iconOnly ? 'w-11 !px-0' : ''} ${className}`}
        >
            {icon}
            {!iconOnly && (playing ? '일시정지' : '미리듣기')}
        </Button>
    )
}
