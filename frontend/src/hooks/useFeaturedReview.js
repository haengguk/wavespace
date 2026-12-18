import { useCallback, useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { isCanceled } from './useApiData'

// "너무 좋아요" 같은 한마디가 큰 자리에 오르지 않게 하는 본문 길이
export const FEATURED_MIN_LENGTH = 40

const TRENDING_URL = '/api/reviews?order=trending&page=0&size=1'
const LATEST_URL = '/api/reviews?order=latest&page=0&size=20'

const longEnough = (review) => (review.comment || '').trim().length >= FEATURED_MIN_LENGTH

// 한쪽이 실패해도 다른 쪽에서 고르도록 빈 목록으로 처리
const loadList = (url, signal) => api.get(url, { signal })
    .then((response) => response.data?.content ?? [])
    .catch((error) => {
        if (!isCanceled(error, signal)) logError('크게 실을 리뷰를 불러오지 못했습니다.', error)
        return []
    })

// 리뷰 화면 맨 위에 크게 싣는 한 편: 최근 7일 반응 1위 → 본문이 긴 최신 리뷰 → 없음(null). 정하는 중은 undefined.
// 회원이 적을 때는 반응 순위가 비는 날이 많아, 순서대로 기다리지 않도록 두 목록을 함께 받음
export default function useFeaturedReview() {
    const [featured, setFeatured] = useState(undefined)
    const [version, setVersion] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        Promise.all([loadList(TRENDING_URL, signal), loadList(LATEST_URL, signal)]).then(([trending, latest]) => {
            if (signal.aborted) return
            setFeatured(trending[0] ?? latest.find(longEnough) ?? null)
        })
        return () => controller.abort()
    }, [version])

    const reload = useCallback(() => setVersion((value) => value + 1), [])
    return { featured, reload }
}
