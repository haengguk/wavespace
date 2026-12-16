import { ChevronLeft } from 'lucide-react'

// 리뷰 화면 제목 줄 오른쪽의 돌아가기. 모양은 '모두 보기 ›'와 같고 되돌아가는 방향이라 화살표만 왼쪽
export default function CloseReviewsButton({ label, onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="relative inline-flex shrink-0 items-center gap-0.5 text-title font-medium text-mb-text-2 transition-colors before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:text-mb-text"
        >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            {label}
        </button>
    )
}
