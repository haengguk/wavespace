import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { isCanceled } from './useApiData'

// 서버가 한 번에 받는 번호 수
const MAX_IDS = 100

// iTunes 아티스트 번호 → 사진. 사진이 없는 번호는 null. 창을 닫았다 열어도 다시 묻지 않도록 세션 동안 보관
let known = new Map()

export function clearArtistPhotos() {
    known = new Map()
}

// 검색 결과처럼 이름과 번호만 있는 아티스트의 사진을 한꺼번에 받음.
// 받는 중이거나 실패하면 값이 없어 이름 첫 글자가 그대로 보임
export function useArtistPhotos(itunesArtistIds) {
    const [photos, setPhotos] = useState(known)
    const key = [...new Set(itunesArtistIds.filter(Boolean).map(Number))].sort((a, b) => a - b).join(',')

    useEffect(() => {
        const missing = key === '' ? [] : key.split(',').map(Number).filter((id) => !photos.has(id)).slice(0, MAX_IDS)
        if (missing.length === 0) return undefined
        const controller = new AbortController()
        api.get('/api/artists/photos', { params: { ids: missing.join(',') }, signal: controller.signal, background: true })
            .then(({ data }) => {
                if (controller.signal.aborted) return
                known = new Map([
                    ...known,
                    ...missing.map((id) => [id, null]),
                    ...data.map(({ itunesArtistId, image }) => [itunesArtistId, image]),
                ])
                setPhotos(known)
            })
            .catch((error) => {
                if (!isCanceled(error, controller.signal)) logError('아티스트 사진을 불러오지 못했습니다.', error)
            })
        return () => controller.abort()
    }, [key, photos])

    return photos
}
