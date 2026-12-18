import { useEffect, useState } from 'react'
import { logError } from '../../utils/logError'
import { fetchPopularSongs } from './genreMood'

// 커버가 서로 다른 인기 곡. 실패하면 빈 목록(스테이지는 고른 커버만, 마무리 카드는 그림 없이)
export default function usePopularSongs(enabled) {
    const [songs, setSongs] = useState([])

    useEffect(() => {
        if (!enabled) return undefined
        let active = true
        fetchPopularSongs()
            .then((list) => { if (active) setSongs(list) })
            .catch((error) => logError('인기 곡 커버를 불러오지 못했습니다.', error))
        return () => { active = false }
    }, [enabled])

    return songs
}
