import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Link2, MessageCircle } from 'lucide-react'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { IconSwap, Tooltip } from '../ui'
import LikeButton from './LikeButton'
import { REACTION_ICON, REACTION_QUIET } from './reactionClass'

const COPIED_MS = 2000

function ShareButton({ url, className = '' }) {
    const toast = useToast()
    const [copied, setCopied] = useState(false)
    const timerRef = useRef(null)
    useEffect(() => () => window.clearTimeout(timerRef.current), [])

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(`${window.location.origin}${url}`)
            setCopied(true)
            window.clearTimeout(timerRef.current)
            timerRef.current = window.setTimeout(() => setCopied(false), COPIED_MS)
        } catch (error) {
            logError('Copy failed', error)
            toast('링크를 복사하지 못했습니다. 글을 열어 주소를 직접 복사해 주세요.', { tone: 'error' })
        }
    }

    return (
        <>
            <Tooltip label={copied ? '복사됨' : '링크 복사'}>
                <button type="button" onClick={copy} aria-label="링크 복사" className={`${REACTION_QUIET} min-w-11 justify-center text-mb-text ${className}`}>
                    <IconSwap from={Link2} to={Check} done={copied} className={REACTION_ICON} />
                </button>
            </Tooltip>
            <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
        </>
    )
}

// 리뷰·커뮤니티 목록이 함께 쓰는 반응 줄: 좋아요 · 댓글 · 링크 복사. 단추 안쪽 여백만큼 왼쪽으로 당겨 아이콘을 위 글과 같은 선에 맞춤.
// url은 글의 상세 주소. 작성자와 한 줄에 놓는 좁은 자리에서는 shareClassName으로 링크 복사를 숨김
export default function ReactionRow({ url, likeCount, liked, commentCount, onToggleLike, shareClassName, className = 'mt-3' }) {
    const comments = commentCount || 0
    return (
        <div className={`-ml-2.5 flex items-center gap-1 ${className}`}>
            <LikeButton quiet label="좋아요" count={likeCount} liked={liked} onClick={onToggleLike} />
            <Link to={`${url}#comments`} aria-label={`댓글 ${comments}개 보기`} className={`${REACTION_QUIET} text-mb-text`}>
                <MessageCircle className={REACTION_ICON} aria-hidden="true" />
                {comments}
            </Link>
            <ShareButton url={url} className={shareClassName} />
        </div>
    )
}
