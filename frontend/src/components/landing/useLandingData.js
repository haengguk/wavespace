import { useMemo } from 'react'
import { useApiData } from '../../hooks/useApiData'
import { CONCERTS_URL, LANDING_SONGS, PREVIEWS_URL, RATINGS_URL } from './landingData'

// 고정 곡 20개에 붙일 미리듣기와 평점(한 번에 묶어 조회), 다가오는 공연 하나. 곡과 커버는 응답을 기다리지 않음.
// status: 미리듣기 응답을 기다리는 동안 loading, 실패를 포함해 끝나면 ready
export default function useLandingData() {
    const previews = useApiData(PREVIEWS_URL)
    const ratings = useApiData(RATINGS_URL)
    const concerts = useApiData(CONCERTS_URL)

    const tracks = useMemo(() => {
        const previewUrls = new Map((previews.data ?? []).map((track) => [track.itunesTrackId, track.previewUrl]))
        const rated = new Map((ratings.data?.songs ?? []).map((rating) => [rating.itunesId, rating]))
        return LANDING_SONGS.map((song) => {
            // 평가가 없는 곡은 0점으로 보이지 않게 비움
            const rating = rated.get(song.itunesId)
            return {
                ...song,
                previewUrl: previewUrls.get(song.itunesId) ?? null,
                averageRating: rating?.reviewCount > 0 ? rating.averageRating : null,
                ratingCount: rating?.reviewCount ?? 0,
            }
        })
    }, [previews.data, ratings.data])

    return {
        status: previews.state === 'loading' ? 'loading' : 'ready',
        tracks,
        concert: concerts.data?.items?.[0] ?? null,
    }
}
