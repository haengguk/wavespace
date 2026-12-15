import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

// 옆 칸 묶음 제목 오른쪽의 '모두 보기 ›'. 보이는 높이는 글자 높이 그대로 두고 가상 요소로 눌림 영역만 44px
export default function MoreLink({ to, title }) {
    return (
        <Link
            to={to}
            aria-label={`${title} 모두 보기`}
            className="mb-more relative inline-flex shrink-0 items-center gap-0.5 rounded text-sm font-medium text-mb-text-2 before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:text-mb-text"
        >
            모두 보기
            <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
        </Link>
    )
}
