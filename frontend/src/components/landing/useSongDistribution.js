import { useApiData } from '../../hooks/useApiData'

// 곡의 실제 별점 분포. 순위 곡은 내부 곡 번호를 먼저 찾은 뒤 분포 조회
export default function useSongDistribution(track) {
    const song = useApiData(track ? `/api/songs/itunes/${track.itunesId}` : null)
    const ratings = useApiData(song.data?.id ? `/api/songs/${song.data.id}/ratings` : null)
    return ratings.data?.distribution ?? null
}
