import { useEffect, useState } from 'react'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'

const RETRY_MS = 2500
const LOADING = { state: 'loading', items: [] }
const HIDDEN = { state: 'hidden', items: [] }

// 비슷한 아티스트. 서버가 수집 중(PENDING)이면 잠시 뒤 한 번만 다시 받고, 그래도 비면 구역을 숨김.
// 데스크톱 사이드와 좁은 화면 하단 두 곳에 그리므로 화면에서 한 번만 조회
export default function useSimilarArtists(artistName, artistId, enabled) {
    const key = `${artistName}|${artistId ?? ''}`
    const [result, setResult] = useState({ key: null, ...LOADING })

    useEffect(() => {
        if (!enabled || !artistId) return undefined
        const controller = new AbortController()
        const { signal } = controller
        let retryTimer = null

        const fetchSimilar = async (retry) => {
            try {
                const { data } = await api.get(`/api/artists/${encodeURIComponent(artistName)}/similar`, {
                    params: { artistId },
                    background: true,
                    signal,
                })
                if (signal.aborted) return
                const items = Array.isArray(data?.items) ? data.items : []
                if (items.length > 0) {
                    setResult({ key, state: 'ready', items })
                } else if (retry && data?.status === 'PENDING') {
                    retryTimer = setTimeout(() => fetchSimilar(false), RETRY_MS)
                } else {
                    setResult({ key, ...HIDDEN })
                }
            } catch (error) {
                if (isCanceled(error, signal)) return
                logError('Failed to fetch similar artists', error)
                setResult({ key, ...HIDDEN })
            }
        }

        fetchSimilar(true)
        return () => {
            controller.abort()
            clearTimeout(retryTimer)
        }
    }, [key, artistName, artistId, enabled])

    if (!enabled) return LOADING
    if (!artistId) return HIDDEN
    return result.key === key ? result : LOADING
}
