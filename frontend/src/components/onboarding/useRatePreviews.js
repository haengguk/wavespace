import { useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import { logError } from '../../utils/logError'

// 인기 곡의 미리듣기 주소(곡 번호 → 주소). 인기 곡 응답에는 주소가 없어 묶어서 조회.
// '더 보기'로 늘어난 곡만 물어 쌓으므로 이미 보이던 재생 단추가 사라지지 않고 곡 수 제한도 없음
export default function useRatePreviews(songs) {
    const [found, setFound] = useState({})
    const askedRef = useRef(new Set())

    useEffect(() => {
        const asked = askedRef.current
        const ids = songs.map((song) => song.trackId).filter((id) => !asked.has(id))
        if (ids.length === 0) return
        ids.forEach((id) => asked.add(id))
        api.get(`/api/music/previews/songs?ids=${ids.join(',')}`)
            .then((response) => {
                const next = Object.fromEntries(response.data.map((track) => [track.itunesTrackId, track.previewUrl]))
                setFound((prev) => ({ ...prev, ...next }))
            })
            .catch((error) => {
                logError('미리듣기를 불러오지 못했습니다.', error)
                // 다음에 곡이 늘어날 때 함께 다시 조회
                ids.forEach((id) => asked.delete(id))
            })
    }, [songs])

    return found
}
