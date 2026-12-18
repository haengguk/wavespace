import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { REACTION, REACTION_PILL, REACTION_PILL_IDLE } from './reactionClass'

// 댓글 수. 누르면 상세 화면의 댓글 위치로. 같은 화면에서 기록을 바꿀 때(replace)는 이어 갈 state도 받음. pill은 채운 알약
export default function CommentLink({ to, count, replace = false, state, pill = false }) {
    return (
        <Link
            to={to}
            replace={replace}
            state={state}
            aria-label={`댓글 ${count || 0}개 보기`}
            className={pill ? `${REACTION_PILL} ${REACTION_PILL_IDLE}` : `${REACTION} text-mb-text-2`}
        >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            댓글 <span>{count || 0}</span>
        </Link>
    )
}
