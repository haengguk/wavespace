import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../api/axios'
import { logError } from '../../utils/logError'

const touchedAt = (review) => review.updatedAt || review.createdAt || ''

// 내 리뷰 응답 → 곡 평가만, 곡마다 하나, 최근에 남기거나 고친 순
export const toRatings = (reviews) => {
    const songs = new Map()
    reviews
        .filter((review) => review.songItunesTrackId)
        .sort((a, b) => touchedAt(b).localeCompare(touchedAt(a)))
        .forEach((review) => {
            if (songs.has(review.songItunesTrackId)) return
            songs.set(review.songItunesTrackId, {
                trackId: review.songItunesTrackId,
                title: review.songTitle,
                imageUrl: review.songImageUrl,
                reviewId: review.id,
                rating: review.rating,
                headline: review.headline,
                comment: review.comment,
            })
        })
    return [...songs.values()]
}

// 첫 평가·팔로우·마무리 단계가 함께 쓰는 내 곡 평가. 최근 것이 앞
export default function useMyRatings(enabled) {
    const [songs, setSongs] = useState([])
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        if (!enabled) return undefined
        let active = true
        api.get('/api/users/me/reviews')
            .then((response) => {
                if (!active) return
                const loaded = toRatings(response.data)
                // 받는 동안 남긴 평가를 이전 응답이 덮어쓰지 않도록 앞에 유지
                setSongs((prev) => [...prev, ...loaded.filter((song) => !prev.some((kept) => kept.trackId === song.trackId))])
                setState('ready')
            })
            .catch((error) => {
                logError('내 평가를 불러오지 못했습니다.', error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [enabled, retryKey])

    const put = useCallback((song) => setSongs((prev) => [song, ...prev.filter((item) => item.trackId !== song.trackId)]), [])
    const remove = useCallback((trackId) => setSongs((prev) => prev.filter((item) => item.trackId !== trackId)), [])
    const retry = useCallback(() => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }, [])
    const rated = useMemo(() => songs.filter((song) => song.rating > 0), [songs])

    return { songs, rated, state, put, remove, retry }
}
