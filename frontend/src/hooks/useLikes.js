import { useCallback, useState } from 'react'
import api from '../api/axios'
import { withLiked } from '../utils/likes'
import { rememberChange } from './useListSnapshot'
import useToggleQueue from './useToggleQueue'

// 글·리뷰·댓글 좋아요. withLike(item)로 덧씌운 값을 그리고, toggleLike(url, item)는 실패하면 되돌린 뒤 error를 돌려줌.
// onResult는 응답 본문에 상태와 수가 오는 API에서 받은 값을 맞출 때 씀
export default function useLikes() {
    const press = useToggleQueue()
    const [pressed, setPressed] = useState({})

    const withLike = useCallback((item) => (item ? withLiked(item, pressed[item.id]) : item), [pressed])

    const toggleLike = useCallback(async (url, item, onResult) => {
        const shown = withLiked(item, pressed[item.id])
        const result = await press(item.id, {
            on: Boolean(shown.liked),
            show: (liked) => {
                setPressed((prev) => ({ ...prev, [item.id]: liked }))
                const { likeCount } = withLiked(shown, liked)
                rememberChange(item, { liked, likeCount })
            },
            send: async () => {
                const data = (await api.post(url))?.data
                if (typeof data?.liked !== 'boolean') return undefined
                onResult?.(data)
                return data.liked
            },
        })
        return result?.reverted ? result.error : null
    }, [press, pressed])

    return { withLike, toggleLike }
}
