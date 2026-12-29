import { useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import { PREVIEW_CHUNK } from '../../hooks/useSongListPreviews'
import { logError } from '../../utils/logError'

// 늘어나는 곡 목록의 미리듣기 주소(곡 번호 → 주소). 목록 응답에는 주소가 없어 묶어서 조회.
// '더 보기'로 늘어난 곡만 물어 쌓으므로 이미 보이던 재생 단추가 사라지지 않음.
// 뒤로 돌아와 긴 목록이 한꺼번에 되살아나도 서버가 한 번에 받는 수를 넘지 않게 나눔.
// background는 자체 로딩 표시가 있는 창용. 화면 로딩 표시에서 제외
export default function useRatePreviews(songs, { background = false } = {}) {
    const [found, setFound] = useState({})
    const askedRef = useRef(new Set())

    useEffect(() => {
        const asked = askedRef.current
        const ids = songs.map((song) => song.trackId).filter((id) => !asked.has(id))
        if (ids.length === 0) return
        ids.forEach((id) => asked.add(id))
        for (let from = 0; from < ids.length; from += PREVIEW_CHUNK) {
            const chunk = ids.slice(from, from + PREVIEW_CHUNK)
            api.get(`/api/music/previews/songs?ids=${chunk.join(',')}`, { background })
                .then((response) => {
                    const next = Object.fromEntries(response.data.map((track) => [track.itunesTrackId, track.previewUrl]))
                    setFound((prev) => ({ ...prev, ...next }))
                })
                .catch((error) => {
                    logError('미리듣기를 불러오지 못했습니다.', error)
                    // 다음에 곡이 늘어날 때 함께 다시 조회
                    chunk.forEach((id) => asked.delete(id))
                })
        }
    }, [songs, background])

    return found
}
