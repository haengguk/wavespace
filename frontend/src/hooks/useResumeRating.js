import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { readResume, withoutResume } from '../utils/resumeRating'

// 로그인 화면에 다녀온 뒤 하던 평가를 한 번만 이어 엶. 저장은 하지 않고 open(별점)만 부름.
// ready: 로그인했고 이미 남긴 평가가 있는지까지 확인된 상태
export default function useResumeRating(ready, open) {
    const location = useLocation()
    const navigate = useNavigate()
    const rating = readResume(location)

    useEffect(() => {
        if (!ready || rating === null) return
        const { to, state } = withoutResume(location)
        navigate(to, { replace: true, state })
        open(rating)
    }, [ready, rating]) // eslint-disable-line react-hooks/exhaustive-deps
}
