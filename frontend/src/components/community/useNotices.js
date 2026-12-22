import { useEffect } from 'react'
import { useApiData } from '../../hooks/useApiData'
import { useListSnapshot } from '../../hooks/useListSnapshot'

const NOTICES_URL = '/api/board/notices'
const EMPTY = []

// 커뮤니티 맨 위 공지. 뒤로 가기로 돌아오면 보관한 공지부터 그려, 되살린 글 목록과 스크롤 위치가 밀리지 않게 함.
// 실패하면 공지만 비우고 글 목록은 그대로
export default function useNotices() {
    const { restored, save } = useListSnapshot(NOTICES_URL)
    const { data, state, retry } = useApiData(NOTICES_URL)
    const received = Array.isArray(data) ? data : null

    useEffect(() => {
        if (received) save({ items: received })
    }, [received, save])

    return {
        notices: received ?? restored?.items ?? EMPTY,
        // 다시 받는 동안은 보이던 공지 유지
        loading: state === 'loading' && !data && !restored,
        reload: retry,
    }
}
