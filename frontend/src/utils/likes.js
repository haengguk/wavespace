export const LIKE_FAILED = '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.'

// 받은 글·리뷰·댓글에 마지막으로 누른 좋아요 상태를 덧씌움. 수는 받은 상태와 다를 때만 하나 더하거나 뺌.
// 누르기 전에 보낸 요청이 늦게 도착해 옛날 값이 와도 화면은 누른 상태 그대로
export function withLiked(item, liked) {
    if (typeof liked !== 'boolean' || Boolean(item.liked) === liked) return item
    return { ...item, liked, likeCount: Math.max((item.likeCount || 0) + (liked ? 1 : -1), 0) }
}
