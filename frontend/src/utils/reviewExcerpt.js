// 이보다 긴 글은 큰 제목 글씨로 보이지 않음
const TITLE_MAX = 60

const oneLine = (text) => (text || '').trim().replace(/\s+/g, ' ')

// 목록과 큰 자리에서 앞세울 글. 제목이 없으면 본문을 제목 자리에 올리고, 제목과 똑같은 본문은 되풀이하지 않음.
// long은 제목 없이 길게 쓴 본문이라 제목 크기로 키우지 않을 글
export function reviewExcerpt(review) {
    const headline = oneLine(review.headline)
    const comment = oneLine(review.comment)
    if (headline) return { title: headline, body: comment === headline ? '' : comment, long: false }
    return { title: comment || '별점만 남긴 평가입니다', body: '', long: comment.length > TITLE_MAX }
}
