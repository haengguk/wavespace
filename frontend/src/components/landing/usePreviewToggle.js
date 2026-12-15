import { usePlayer } from '../../context/playerState'
import { toQueueItem } from './landingData'

// 곡 하나의 30초 미리듣기를 전역 플레이어로 재생·일시정지
export default function usePreviewToggle(track) {
    const player = usePlayer()
    const available = Boolean(track?.previewUrl)
    const current = available && player.isCurrent(track.id)
    const playing = current && player.playing

    const toggle = () => {
        if (!available) return
        if (current) player.toggle()
        else player.play([toQueueItem(track)])
    }

    return { available, playing, toggle }
}
