import { Link } from 'react-router-dom'
import { MessageSquare } from 'lucide-react'

// 타임라인·커뮤니티 카드의 댓글 수. 누르면 상세 화면의 댓글 위치로
export default function CommentLink({ to, count }) {
    return (
        <Link
            to={to}
            aria-label={`댓글 ${count || 0}개 보기`}
            className="mb-press relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-mb-text-2 before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"
        >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            댓글 {count || 0}
        </Link>
    )
}
