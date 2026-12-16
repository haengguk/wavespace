import { useEffect, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { RATING_VALUES } from '../../utils/rating'
import { rememberScroll, scrollKeyOf } from '../../utils/scrollPositions'

// 별점 단위에 맞는 값 하나만 인정하고 나머지는 필터 없음
function readRating(searchParams) {
    const values = searchParams.getAll('rating')
    if (searchParams.get('tab') !== 'reviews' || values.length !== 1) return null
    return RATING_VALUES.find((rating) => String(rating) === values[0]) ?? null
}

// 곡·앨범 리뷰 화면의 별점 필터. 새로고침과 공유에도 남도록 주소(?tab=reviews&rating=4.5)가 기준.
// 바꿀 때는 기록을 늘리지 않고 state를 이어, 닫기와 뒤로 가기가 떠나온 첫 화면으로 돌아감
export default function useRatingFilter() {
    const location = useLocation()
    const [searchParams, setSearchParams] = useSearchParams()
    const scrollKey = scrollKeyOf(location)
    const replacedRef = useRef(false)

    // 바뀐 기록에는 스크롤 위치가 없으므로 지금 위치를 옮겨 적음. 리뷰를 보고 돌아올 때 맨 위로 가는 일 방지
    useEffect(() => {
        if (!replacedRef.current) return
        replacedRef.current = false
        rememberScroll(scrollKey, Math.round(window.scrollY))
    }, [scrollKey])

    const setRatingFilter = (rating) => {
        const next = new URLSearchParams(searchParams)
        if (rating == null) next.delete('rating')
        else next.set('rating', rating)
        replacedRef.current = true
        // 기록을 바꾸면 key가 'default'가 아니게 되므로, 바로 들어와 돌아갈 곳이 없다는 사실은 state로 이음
        const state = location.key === 'default' ? { ...location.state, direct: true } : location.state
        setSearchParams(next, { replace: true, state })
    }

    return [readRating(searchParams), setRatingFilter]
}
