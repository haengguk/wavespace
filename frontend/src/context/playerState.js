import { createContext, useContext } from 'react'

// 재생 목록 한 칸: { id: itunesTrackId, title, artist, cover, previewUrl, to }
export const PlayerContext = createContext({
    current: null,
    playing: false,
    play: () => {},
    toggle: () => {},
    isCurrent: () => false,
})

export const usePlayer = () => useContext(PlayerContext)

// 앨범 수록곡 응답을 재생 목록 칸으로 변환. 미리듣기가 없는 곡은 목록에서 제외
export function toPreviewQueue(tracks, { cover, artist } = {}) {
    return tracks
        .filter((track) => track.previewUrl)
        .map((track) => ({
            id: String(track.itunesTrackId),
            title: track.title,
            artist: track.artist || artist || '',
            cover: cover || null,
            previewUrl: track.previewUrl,
            to: `/songs/${track.itunesTrackId}`,
        }))
}
