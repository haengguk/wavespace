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
                versions: [review.songItunesTrackId],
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

// versions는 이 평가를 함께 쓰는 곡 번호. 같은 곡의 다른 판을 눌러 고쳐도 평가는 하나라, 겹치면 한 곡으로 세고 앞의 값을 남김
const combine = (first, rest) => {
    const isSame = (song, other) => song.versions.some((trackId) => other.versions.includes(trackId))
    return [
        ...first.map((song) => {
            const same = rest.filter((other) => isSame(song, other))
            return { ...song, versions: [...new Set([song, ...same].flatMap((item) => item.versions))] }
        }),
        ...rest.filter((other) => !first.some((song) => isSame(song, other))),
    ]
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
                setSongs((prev) => combine(prev, loaded))
                setState('ready')
            })
            .catch((error) => {
                logError('내 평가를 불러오지 못했습니다.', error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [enabled, retryKey])

    const find = (trackId) => songs.find((song) => song.versions.includes(trackId))
    const put = useCallback((song) => setSongs((prev) => combine([song], prev)), [])
    const remove = useCallback((trackId) => setSongs((prev) => prev.filter((song) => !song.versions.includes(trackId))), [])
    const retry = useCallback(() => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }, [])
    const rated = useMemo(() => songs.filter((song) => song.rating > 0), [songs])

    return { rated, state, find, put, remove, retry }
}
