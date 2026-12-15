// 평가 창은 누를 때만 필요해 첫 번들에서 분리. 단추에 포인터·초점이 오면 미리 받아 첫 열림 지연 최소화
export const OPEN_QUICK_REVIEW_EVENT = 'wavespace:open-quick-review'

export const openQuickReview = () => window.dispatchEvent(new Event(OPEN_QUICK_REVIEW_EVENT))

export const loadQuickReviewDialog = () => import('../components/home/QuickReviewDialog')

export const preloadQuickReview = () => { loadQuickReviewDialog().catch(() => {}) }
