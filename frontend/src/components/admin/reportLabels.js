export const TARGET_TYPE_LABEL = {
    REVIEW: '리뷰',
    POST: '게시글',
    POST_COMMENT: '게시글 댓글',
    LIST: '리스트',
    LIST_COMMENT: '리스트 댓글',
    REVIEW_COMMENT: '리뷰 댓글',
}

// 신고 화면(ReportButton)의 긴 사유를 목록용으로 줄인 이름
export const REASON_LABEL = {
    COPYRIGHT: '저작권',
    PRIVACY: '개인정보·명예훼손',
    ABUSE: '욕설·혐오',
    SPAM: '광고·도배',
    OTHER: '기타',
}

export const ACTION_LABEL = {
    HIDE: '숨김',
    DISMISS: '기각',
}

// 문장 속 대상 이름. "이 리뷰를 숨길까요?"
export const targetNoun = (targetType) => TARGET_TYPE_LABEL[targetType] ?? '콘텐츠'

export const SUSPEND_OPTIONS = [
    { value: 'none', label: '안 함' },
    { value: '7', label: '7일' },
    { value: '30', label: '30일' },
    { value: 'forever', label: '무기한' },
]

// 정지 선택값 → 요청 본문의 days. 무기한은 null
export const suspendDays = (value) => (value === 'forever' ? null : Number(value))

export const suspendLabel = (value) => SUSPEND_OPTIONS.find((option) => option.value === value)?.label ?? ''

// 사유를 많은 순으로 "욕설·혐오 2, 광고·도배 1"
export const summarizeReasons = (reasons = {}) => Object.entries(reasons)
    .sort((a, b) => b[1] - a[1])
    .map(([reason, count]) => `${REASON_LABEL[reason] ?? reason} ${count}`)
    .join(', ')

// 서버가 무기한 정지를 9999년 날짜로 표현
export const isIndefinite = (value) => typeof value === 'string' && value.startsWith('9999')

// 받침 유무로 목적격 조사 선택. "리뷰를", "게시글을"
export const withObjectParticle = (word) => {
    const code = word.charCodeAt(word.length - 1) - 0xac00
    if (code < 0 || code > 11171) return `${word}을(를)`
    return `${word}${code % 28 === 0 ? '를' : '을'}`
}
