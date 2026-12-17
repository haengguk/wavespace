import { createContext, useContext, useSyncExternalStore } from 'react'

// 재생 위치 한 칸: 어느 곡(id)의 몇 초(current)인지와 전체 길이(duration). 재생 전이나 정지 뒤에는 id가 null
export const IDLE_PROGRESS = Object.freeze({ id: null, current: 0, duration: 0 })

// 재생 목록 한 칸: { id: itunesTrackId, title, artist, cover, previewUrl, to }
export const PlayerContext = createContext({
    current: null,
    playing: false,
    error: '',
    play: () => {},
    toggle: () => {},
    seek: () => {},
    close: () => {},
    stopHidden: () => {},
    isCurrent: () => false,
    subscribeProgress: () => () => {},
    getProgress: () => IDLE_PROGRESS,
    isFullyLoaded: () => false,
})

export const usePlayer = () => useContext(PlayerContext)

// 재생을 눌렀지만 소리를 아직 기다리는 중인지. 잠깐씩 바뀌는 값이라 PlayerContext와 나눠 재생 단추만 다시 그림
export const PlayerBufferingContext = createContext(false)

export const usePlayerBuffering = () => useContext(PlayerBufferingContext)

// 재생 위치는 컨텍스트 값에 넣지 않아 구독한 컴포넌트만 다시 그림. 초마다 앱 전체가 다시 그려지는 것 방지
export function usePlayerProgress() {
    const { subscribeProgress, getProgress } = useContext(PlayerContext)
    return useSyncExternalStore(subscribeProgress, getProgress)
}

// 곡 목록 응답을 재생 목록 칸으로 변환. 미리듣기가 없는 곡은 목록에서 제외. 커버는 앨범 하나의 것을 넘기거나 곡마다 실린 것
export function toPreviewQueue(tracks, { cover, artist } = {}) {
    return tracks
        .filter((track) => track.previewUrl)
        .map((track) => ({
            id: String(track.itunesTrackId),
            title: track.title,
            artist: track.artist || artist || '',
            cover: cover || track.imageUrl || null,
            previewUrl: track.previewUrl,
            to: `/songs/${track.itunesTrackId}`,
        }))
}
