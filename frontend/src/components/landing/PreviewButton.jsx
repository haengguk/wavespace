import { Pause, Play } from 'lucide-react'
import usePreviewToggle from './usePreviewToggle'
import { subjectLine } from './landingData'

const TONES = {
    ink: 'bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover',
    // 목록 줄마다 놓이는 단추. 검정 원이 줄줄이 서지 않도록 연회색 채움
    soft: 'bg-mb-surface-2 text-mb-text hover:bg-mb-surface-3',
}

// 둥근 ▶ 미리듣기 단추. 재생 중이면 일시정지 아이콘
export default function PreviewButton({ track, size = 40, tone = 'ink' }) {
    const { available, playing, toggle } = usePreviewToggle(track)
    if (!available) return null
    const icon = Math.round(size * 0.42)

    return (
        <button
            type="button"
            onClick={(event) => {
                event.stopPropagation()
                toggle()
            }}
            aria-label={playing ? `${subjectLine(track)} 일시정지` : `${subjectLine(track)} 30초 미리듣기`}
            aria-pressed={playing}
            style={{ width: size, height: size }}
            className={`lv-press inline-flex shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text ${TONES[tone]}`}
        >
            {playing
                ? <Pause aria-hidden="true" style={{ width: icon, height: icon }} fill="currentColor" strokeWidth={0} />
                : <Play aria-hidden="true" style={{ width: icon, height: icon, marginLeft: icon * 0.12 }} fill="currentColor" strokeWidth={0} />}
        </button>
    )
}
