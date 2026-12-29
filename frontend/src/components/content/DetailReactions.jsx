import { Link, useLocation } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { replacedState } from '../../utils/directEntry'
import CopyLinkButton from './CopyLinkButton'
import LikeButton from './LikeButton'
import { REACTION, REACTION_ICON } from './reactionClass'

// 댓글 입력 줄이 바로 아래라 '댓글'을 누르면 그 칸으로. 로그인 전이라 칸이 없으면 댓글 자리로 이동
const focusCommentField = (event) => {
    const field = document.getElementById('new-comment')
    if (!field || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    field.focus()
}

// 커뮤니티 글·리뷰 상세의 본문 끝. 집계 한 줄 아래로 위아래 선 사이에 좋아요 · 댓글 · 링크 복사.
// 숫자는 집계 줄에만 두고 단추는 글자만. meta는 집계 앞에 붙일 내용(작성 시각 등).
// 아래 선이 댓글 입력 줄의 위 선이 되도록 CommentSection을 바로 이어 둠
export default function DetailReactions({ likeLabel, likeCount, liked, onLike, commentCount, meta, className = '' }) {
    const location = useLocation()
    return (
        <div className={className}>
            <p className="text-sm text-mb-text-2">
                {meta && <>{meta}{' · '}</>}
                {`좋아요 ${likeCount || 0} · 댓글 ${commentCount || 0}`}
            </p>
            <div className="mt-3 border-y border-mb-border py-1">
                <div className="-ml-2 flex flex-wrap items-center gap-x-2">
                    <LikeButton hideCount label={likeLabel} count={likeCount} liked={liked} onClick={onLike} />
                    <Link
                        to="#comments"
                        replace
                        state={replacedState(location)}
                        aria-label={`댓글 ${commentCount || 0}개 보기`}
                        onClick={focusCommentField}
                        className={`${REACTION} text-mb-text`}
                    >
                        <MessageCircle className={REACTION_ICON} aria-hidden="true" />
                        댓글
                    </Link>
                    <CopyLinkButton />
                </div>
            </div>
        </div>
    )
}
