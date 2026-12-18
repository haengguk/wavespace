import PlayButton from '../ui/PlayButton'
import usePreview from './usePreview'

// 카드·목록 안의 둥근 재생 단추
export default function PreviewButton({ target, title, variant, solid = false, eager = true, className = '' }) {
    const { unavailable, loaded, playing, loading, buttonProps } = usePreview(target, title, { eager })
    return (
        <PlayButton
            {...buttonProps}
            variant={variant}
            solid={solid}
            playing={playing}
            loaded={loaded}
            loading={loading}
            ariaDisabled={unavailable}
            title={unavailable ? '미리듣기 없음' : undefined}
            className={className}
        />
    )
}
