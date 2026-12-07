import { useEffect, useState } from 'react'
import { logError } from '../../utils/logError'
import { loadPreview, previewTargetOf } from '../../utils/reviewPreview'

// 아티스트 대표곡 미리듣기. undefined는 조회 전, null은 미리듣기 없음. enabled가 되면 한 번만 조회
export default function useArtistPreview(artistName, artistId, enabled) {
    const [item, setItem] = useState(undefined)

    useEffect(() => {
        if (!enabled) return undefined
        let active = true
        loadPreview(previewTargetOf({ targetType: 'ARTIST', artistName, itunesArtistId: artistId }))
            .then((next) => { if (active) setItem(next) })
            .catch((error) => {
                logError('Failed to fetch artist preview', error)
                if (active) setItem(null)
            })
        return () => { active = false }
    }, [artistName, artistId, enabled])

    return item
}
