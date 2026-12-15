import { useMemo } from 'react'
import { useApiData } from '../../hooks/useApiData'
import { CONCERTS_URL, SONGS_URL, previewsUrl } from './landingData'

// 순위 곡 20개와 그 미리듣기(한 번에 묶어 조회), 다가오는 공연 하나.
// status: 순위·미리듣기 응답을 기다리는 동안 loading, 곡이 있으면 ready, 실패하거나 비면 empty(예시 부품을 숨기고 조용히 마감)
export default function useLandingData() {
    const songs = useApiData(SONGS_URL)
    const items = useMemo(() => songs.data?.items ?? [], [songs.data])
    const previews = useApiData(previewsUrl(items.map((item) => item.itunesId)))
    const concerts = useApiData(CONCERTS_URL)

    const tracks = useMemo(() => {
        const found = new Map((previews.data ?? []).map((track) => [track.itunesTrackId, track.previewUrl]))
        return items.map((item) => ({
            id: String(item.itunesId),
            itunesId: item.itunesId,
            title: item.title,
            artist: item.artist,
            album: item.album,
            cover: item.imageUrl,
            genre: item.genre ?? null,
            releaseYear: item.releaseYear ?? null,
            averageRating: item.averageRating ?? null,
            ratingCount: item.ratingCount ?? 0,
            previewUrl: found.get(item.itunesId) ?? null,
        }))
    }, [items, previews.data])

    const status = songs.state === 'loading' || (items.length > 0 && previews.state === 'loading')
        ? 'loading'
        : items.length > 0 ? 'ready' : 'empty'

    return {
        status,
        tracks,
        concert: concerts.data?.items?.[0] ?? null,
    }
}
