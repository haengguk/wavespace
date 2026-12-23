import { useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import { logError } from '../../utils/logError'
import { RATING_VALUES, distributionCounts } from '../../utils/rating'

const PAGE_SIZE = 10
const NONE = { items: [], page: 0, last: true, lead: null, total: 0, withdrawn: 0, failed: false, more: 'idle' }

// 글 없이 별점만 남긴 사람. rating이 null이면 모든 별점. 줄·목록·창이 같은 상태를 공유하므로 창을 닫았다 열어도 더 보기로 읽은 만큼 남음.
// url은 곡·앨범·아티스트의 raters/rating-only 주소이고 리뷰 화면이 아니면 null. summary(평가 요약)를 다시 받을 때마다 새로 맞춤.
// 요약의 숫자로 별점만 남긴 사람이 있을 수 없으면 요청하지 않음
export default function useRatingOnlyPeople(url, summary, rating) {
    const mayExist = (summary?.reviewCount ?? 0) > (summary?.writtenReviewCount ?? 0)
        && (rating == null || distributionCounts(summary.distribution)[RATING_VALUES.indexOf(rating)] > 0)
    const ratingQuery = rating == null ? '' : `rating=${rating}&`
    const target = url && mayExist ? `${url}${url.includes('?') ? '&' : '?'}${ratingQuery}size=${PAGE_SIZE}` : null
    const [state, setState] = useState({ ...NONE, target: null })
    const [attempt, setAttempt] = useState(0)
    const controllerRef = useRef(null)

    useEffect(() => {
        if (!target) return undefined
        const controller = new AbortController()
        controllerRef.current = controller
        api.get(target, { signal: controller.signal })
            .then(({ data }) => {
                if (controller.signal.aborted) return
                setState({
                    ...NONE,
                    target,
                    items: data.content,
                    last: data.last,
                    lead: data.lead,
                    total: data.totalCount,
                    withdrawn: data.withdrawnCount,
                })
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('별점만 남긴 사람을 불러오지 못했습니다.', error)
                // 다시 맞추기만 실패했으면 보이던 사람은 그대로
                setState((prev) => (prev.target === target ? { ...prev, more: 'idle' } : { ...NONE, target, failed: true }))
            })
        return () => controller.abort()
    }, [target, summary, attempt])

    const loadMore = () => {
        const { signal } = controllerRef.current
        setState((prev) => ({ ...prev, more: 'loading' }))
        api.get(`${target}&page=${state.page + 1}`, { signal })
            .then(({ data }) => {
                if (signal.aborted) return
                setState((prev) => {
                    // 그 사이 앞에 사람이 늘면 경계의 사람이 다시 올 수 있음
                    const seen = new Set(prev.items.map((person) => person.id))
                    return {
                        ...prev,
                        items: [...prev.items, ...data.content.filter((person) => !seen.has(person.id))],
                        page: data.page,
                        last: data.last,
                        more: 'idle',
                    }
                })
            })
            .catch((error) => {
                if (isCanceled(error, signal)) return
                logError('별점만 남긴 사람을 더 불러오지 못했습니다.', error)
                setState((prev) => ({ ...prev, more: 'failed' }))
            })
    }

    const retry = () => {
        setState({ ...NONE, target: null })
        setAttempt((count) => count + 1)
    }

    const current = target && state.target === target ? state : NONE
    return { ...current, loading: Boolean(target) && state.target !== target, loadMore, retry }
}
