import { useAuth } from '../../context/authState'
import { useApiData } from '../../hooks/useApiData'

// 보는 사람 기준 값이라 로그인했고 남의 프로필일 때만 요청. 리뷰 목록과 함께 시작해 카드가 늦게 끼어들지 않도록 화면 최상단에서 호출
export function useTasteMatch(userId) {
    const { user } = useAuth()
    const comparable = user != null && String(user.id) !== String(userId)
    const { data, state } = useApiData(comparable ? `/api/users/${userId}/taste-match` : null)
    return comparable && state === 'ready' ? data : null
}
