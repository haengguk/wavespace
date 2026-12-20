import { formatRating } from './rating'

const removedNote = (removed) => (removed ? ' 나중에 듣기에서도 뺐습니다.' : '')

// 저장·삭제 알림 문구. 글(제목·본문)이 있으면 리뷰, 별점만이면 평가. removed는 평가하면서 나중에 듣기에서 빠졌는지
export function reviewSavedMessage({ edited = false, listened = false, withText = false, removed = false } = {}) {
    const noun = withText ? '리뷰를' : '평가를'
    const saved = listened
        ? `${noun} ${edited ? '저장하고' : '등록하고'} 들은 기록에 남겼습니다.`
        : `${noun} ${edited ? '수정했습니다.' : '등록했습니다.'}`
    return saved + removedNote(removed)
}

// 별만 눌러 새로 평가한 알림
export const quickRatedMessage = (rating, removed) => `${formatRating(rating)}점으로 평가했습니다.${removedNote(removed)}`

export const reviewDeletedMessage = (withText) => (withText ? '리뷰를 삭제했습니다.' : '평가를 삭제했습니다.')
