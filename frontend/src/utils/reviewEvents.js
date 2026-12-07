// 평가 창은 홈 작성기와 상단 바 + 단추 두 곳에서 열려, 저장 소식은 이벤트로 타임라인에 전달
export const REVIEW_SAVED_EVENT = 'wavespace:review-saved'

export const notifyReviewSaved = () => window.dispatchEvent(new Event(REVIEW_SAVED_EVENT))
