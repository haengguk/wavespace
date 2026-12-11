import { useMemo } from 'react'
import useSongPreview from '../components/artist/useSongPreview'
import { useApiData } from './useApiData'

// 서버가 한 번에 받는 곡 수
export const PREVIEW_CHUNK = 50

const previewsUrl = (songs) => (songs.length > 0 ? `/api/music/previews/songs?ids=${songs.map((song) => song.itunesId).join(',')}` : null)

// 순위처럼 곡이 많은 목록의 미리듣기. 곡마다 따로 물으면 iTunes 호출 제한에 걸리므로 묶어서 조회하고 순서대로 이어 들음.
// 앞 묶음은 바로, 나머지는 loadRest일 때. 돌려주는 함수는 순번을 받아 { preview, missing }을 줌.
// preview는 재생 상태와 여닫기(아직 모르면 null), missing은 조회가 끝났는데 미리듣기가 없는 곡
export default function useSongListPreviews(songs, loadRest) {
    const first = useApiData(previewsUrl(songs.slice(0, PREVIEW_CHUNK)))
    const rest = useApiData(loadRest ? previewsUrl(songs.slice(PREVIEW_CHUNK, PREVIEW_CHUNK * 2)) : null)

    const tracks = useMemo(() => {
        const found = new Map([...(first.data ?? []), ...(rest.data ?? [])].map((track) => [track.itunesTrackId, track.previewUrl]))
        return songs.map((song) => ({
            itunesTrackId: song.itunesId,
            title: song.title,
            artist: song.artist,
            imageUrl: song.imageUrl,
            previewUrl: found.get(song.itunesId),
        }))
    }, [songs, first.data, rest.data])
    const previewOf = useSongPreview(tracks)

    return (index) => ({
        preview: previewOf(tracks[index]),
        missing: !tracks[index].previewUrl && (index < PREVIEW_CHUNK ? first : rest).state === 'ready',
    })
}
