import { Plus } from 'lucide-react'
import { preloadQuickReview } from '../../utils/quickReview'

// 어느 화면에서나 곡·앨범을 골라 바로 평가. 홈 작성기의 '곡·앨범 평가하기'와 같은 창을 Navbar가 엶
export default function QuickReviewButton({ open, onOpen, className = '' }) {
    return (
        <button
            type="button"
            onClick={onOpen}
            onPointerEnter={preloadQuickReview}
            onFocus={preloadQuickReview}
            aria-label="곡·앨범 평가하기"
            aria-haspopup="dialog"
            title="곡·앨범 평가하기"
            className={`h-11 w-11 items-center justify-center rounded-lg hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] xl:w-auto xl:gap-1.5 xl:px-3 ${open ? 'bg-mb-surface-2 text-mb-accent-text' : 'text-mb-text'} ${className}`}
        >
            <Plus className="h-5 w-5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
            <span className="hidden text-title font-semibold xl:inline" aria-hidden="true">평가</span>
        </button>
    )
}
