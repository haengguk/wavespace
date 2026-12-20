import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { LIKE_FAILED } from '../utils/likes'
import { logError } from '../utils/logError'
import useLikes from './useLikes'

// 글·리뷰 하나의 좋아요. 화면에 그릴 item(누른 상태 반영)과 누르는 함수를 돌려줌.
// 공개 화면(리뷰 탐색)에서도 쓰여 로그인 전이면 로그인 뒤 이 화면으로 복귀
export default function useLikeToggle(url, item) {
    const { withLike, toggleLike } = useLikes()
    const toast = useToast()
    const { user } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()

    const toggle = async () => {
        if (!user) {
            navigate('/login', { state: { from: location } })
            return
        }
        const error = await toggleLike(url, item)
        if (!error) return
        logError(LIKE_FAILED, error)
        toast(LIKE_FAILED, { tone: 'error' })
    }
    return [withLike(item), toggle]
}
