// 저장·삭제 알림 문구. 글(제목·본문)이 있으면 리뷰, 별점만이면 평가
export function reviewSavedMessage({ edited = false, listened = false, withText = false } = {}) {
    const noun = withText ? '리뷰를' : '평가를'
    if (listened) return `${noun} ${edited ? '저장하고' : '등록하고'} 들은 기록에 남겼습니다.`
    return `${noun} ${edited ? '수정했습니다.' : '등록했습니다.'}`
}

export const reviewDeletedMessage = (withText) => (withText ? '리뷰를 삭제했습니다.' : '평가를 삭제했습니다.')
