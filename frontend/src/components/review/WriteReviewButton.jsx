import { useLocation } from 'react-router-dom'
import { useAuth } from '../../context/authState'
import { openQuickReview, preloadQuickReview } from '../../utils/quickReview'
import { Button } from '../ui'

// 곡·앨범을 골라 바로 평가하는 창을 엶. 로그인 전에는 로그인 화면으로 가고 마치면 이 화면으로 복귀
export default function WriteReviewButton({ className = '' }) {
    const { user } = useAuth()
    const location = useLocation()
    if (!user) return <Button to="/login" state={{ from: location }} className={className}>리뷰 쓰기</Button>
    return (
        <Button onClick={openQuickReview} onPointerEnter={preloadQuickReview} onFocus={preloadQuickReview} aria-haspopup="dialog" className={className}>
            리뷰 쓰기
        </Button>
    )
}
