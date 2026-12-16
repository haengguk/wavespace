import { useMemo } from 'react'
import { useApiData } from '../../hooks/useApiData'
import { CONCERTS_URL, SONGS_URL, landingSongs, popularUrl, previewsUrl } from './landingData'

const NONE = []

// 순위 곡과 모자란 만큼의 인기 곡 20개, 그 미리듣기(한 번에 묶어 조회), 다가오는 공연 하나.
// status: 곡·미리듣기 응답을 기다리는 동안 loading, 곡이 있으면 ready, 순위가 실패하거나 곡이 없으면 empty(예시 부품을 숨기고 조용히 마감)
export default function useLandingData() {
    const ranking = useApiData(SONGS_URL)
    const ranked = ranking.data?.items ?? NONE
    const fillUrl = ranking.state === 'ready' ? popularUrl(ranked) : null
    const popular = useApiData(fillUrl)
    const filling = fillUrl !== null && popular.state === 'loading'

    // 채우는 중에는 미리듣기를 두 번 묻지 않도록 곡 목록을 비워 둠
    const songs = useMemo(() => (filling ? NONE : landingSongs(ranked, popular.data?.content ?? NONE)),
        [filling, ranked, popular.data])
    const previews = useApiData(previewsUrl(songs.map((song) => song.itunesId)))
    const concerts = useApiData(CONCERTS_URL)

    const tracks = useMemo(() => {
        const found = new Map((previews.data ?? []).map((track) => [track.itunesTrackId, track.previewUrl]))
        return songs.map((song) => ({ ...song, id: String(song.itunesId), previewUrl: found.get(song.itunesId) ?? null }))
    }, [songs, previews.data])

    const status = ranking.state === 'loading' || filling || (songs.length > 0 && previews.state === 'loading')
        ? 'loading'
        : songs.length > 0 ? 'ready' : 'empty'

    return {
        status,
        tracks,
        concert: concerts.data?.items?.[0] ?? null,
    }
}
