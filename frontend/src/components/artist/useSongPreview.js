import { useMemo } from 'react'
import { toPreviewQueue, usePlayer } from '../../context/playerState'

// 보이는 순서대로 이어 듣는 미리듣기. 곡을 넘기면 그 곡의 재생 상태와 여닫기를, 미리듣기 주소가 없는 곡이면 null을 돌려줌.
// playOptions({ hideBar } 등)를 넘기면 player.play에 그대로 전달
export default function useSongPreview(songs, ...playOptions) {
    const player = usePlayer()
    const queue = useMemo(() => toPreviewQueue(songs), [songs])

    return (song) => {
        if (!song.previewUrl) return null
        const id = String(song.itunesTrackId)
        const loaded = player.isCurrent(id)
        return {
            loaded,
            playing: loaded && player.playing,
            toggle: () => (loaded ? player.toggle() : player.play(queue, queue.findIndex((item) => item.id === id), ...playOptions)),
        }
    }
}
