import { previewTargetOf } from '../../utils/reviewPreview'
import PreviewButton from '../review/PreviewButton'
import { PlayButton } from '../ui'

// 인기 곡 한 줄의 재생 단추. 미리듣기 주소를 이미 받은 곡은 목록을 이어 듣고(preview는 useSongPreview 결과),
// 주소를 모르는 곡은 누를 때 조회. 그런 곡이 많은 목록은 eager를 꺼 미리 조회하지 않음
export default function SongPreviewButton({ song, preview, variant, eager = true, className = '' }) {
    if (preview) {
        return (
            <PlayButton
                variant={variant}
                playing={preview.playing}
                loaded={preview.loaded}
                onClick={preview.toggle}
                aria-label={preview.playing ? `${song.title} 미리듣기 일시정지` : `${song.title} 미리듣기`}
                className={className}
            />
        )
    }
    if (!song.itunesTrackId) return null
    return (
        <PreviewButton
            target={previewTargetOf({ songItunesTrackId: song.itunesTrackId })}
            title={song.title}
            variant={variant}
            eager={eager}
            className={className}
        />
    )
}
