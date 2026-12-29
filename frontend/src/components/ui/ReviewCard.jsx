import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { contentMenuItems } from '../content/contentMenu'
import LikeButton from '../content/LikeButton'
import { DeleteConfirm } from '../content/OwnerActions'
import { REACTION_ICON, REACTION_QUIET } from '../content/reactionClass'
import HideDialog from '../content/HideDialog'
import ReportDialog from '../content/ReportDialog'
import Avatar from './Avatar'
import OperatorBadge from './OperatorBadge'
import ErrorNotice from './ErrorNotice'
import ExpandableComment from './ExpandableComment'
import OverflowMenu from './OverflowMenu'
import RatingLine from './RatingLine'
import UserLink from './UserLink'
import { useAuth } from '../../context/authState'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { formatRating, roundToHalf } from '../../utils/rating'
import { useCardLink } from '../../hooks/useCardLink'
import { authorName } from '../../utils/userName'
import { hasReviewText } from '../../utils/reviewText'

// 곡·앨범 첫 화면에 나란히 놓는 '인기 리뷰' 타일: 별점 줄 → 제목·본문 → 작성자와 반응. 세로로 쌓는 목록은 ReviewRows.
// 나란히 놓인 카드의 높이가 달라도 마지막 줄은 늘 바닥에 붙음.
// mine: 여러 사람의 리뷰가 섞인 목록에서 내 것을 알리는 '내 리뷰' 표시. 내 리뷰만 모인 목록에서는 넘기지 않음
export default function ReviewCard({ review, isOwner = false, mine = false, busy = false, error = '', onToggleLike, onEdit, onDelete, onHidden }) {
    const { user } = useAuth()
    const menuButtonRef = useRef(null)
    const [confirming, setConfirming] = useState(false)
    const [reporting, setReporting] = useState(false)
    const [hiding, setHiding] = useState(false)
    const [now] = useState(() => Date.now())
    const written = formatRelativeTime(review.createdAt, now)
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const comment = review.comment || ''
    const comments = review.commentCount || 0
    const rating = <RatingLine value={review.rating} size="sm" />

    const menuItems = contentMenuItems({
        user,
        isOwner,
        onEdit,
        onDelete: () => setConfirming(true),
        onReport: () => setReporting(true),
        onHide: () => setHiding(true),
    })

    return (
        <>
            {/* 카드 빈 곳 어디를 눌러도 리뷰 상세. 안쪽 링크·단추는 useCardLink가 걸러 각자 동작.
                min-w-0은 격자 안에서 긴 이름이 말줄임되지 않고 카드를 화면 밖으로 미는 것 방지 */}
            <article onClick={openReview} className="mb-card-hover mb-tile flex min-w-0 flex-col p-4 sm:p-5">
                <div className="flex h-6 items-center gap-2">
                    {/* 글자 제목이 없으면 별점이 상세 링크를 맡음. 안이 별 대체 문구뿐이라 목적지를 앞에 붙인 이름 지정 */}
                    {review.headline ? rating : (
                        <Link
                            to={reviewUrl}
                            aria-label={`리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점`}
                            className="mb-hit inline-flex rounded"
                        >
                            {rating}
                        </Link>
                    )}
                    {written && (
                        <Link to={reviewUrl} className="mb-hit ml-auto shrink-0 rounded text-sm text-mb-text-2 hover:text-mb-text hover:underline">
                            <time dateTime={review.createdAt} title={formatDateTime(review.createdAt)}>{written}</time>
                        </Link>
                    )}
                    {/* 같은 화면에 목록·본문의 '더 보기'가 있어 이름으로 구별 */}
                    <OverflowMenu label="리뷰 메뉴" items={menuItems} buttonRef={menuButtonRef} className={`-my-2.5 -mr-3 ${written ? '-ml-2' : 'ml-auto'}`} />
                </div>

                <div className="flex-1 pb-4">
                    {review.headline && (
                        <Link to={reviewUrl} className="mb-hit mt-3 block rounded text-lead font-bold leading-snug tracking-[-0.02em] text-mb-text [overflow-wrap:anywhere]">
                            {review.headline}
                        </Link>
                    )}
                    {comment.trim() !== '' && (
                        <ExpandableComment
                            text={comment}
                            linkify
                            className={`${review.headline ? 'mt-1.5' : 'mt-3'} max-w-[68ch] whitespace-pre-wrap text-body leading-[1.65] text-mb-text [overflow-wrap:break-word]`}
                        />
                    )}
                </div>

                <div className="flex items-center gap-2 border-t border-mb-border pt-3">
                    <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full">
                        <Avatar name={authorName(review.username)} path={review.avatarPath} operator={review.operator} size={24} />
                    </UserLink>
                    <span className="mb-hit-box min-w-0 truncate text-sm">
                        <UserLink userId={review.userId} username={review.username} className="mb-hit font-semibold text-mb-text hover:underline">
                            {authorName(review.username)}
                        </UserLink>
                    </span>
                    {review.operator && <OperatorBadge />}
                    {mine && <span className="shrink-0 rounded-full bg-mb-accent px-2 py-0.5 text-xs font-semibold text-mb-accent-ink">내 리뷰</span>}
                    {/* 숫자가 카드 오른쪽 여백 선에 맞도록 단추 안쪽 여백만큼 밀어냄 */}
                    <div className="-mr-2.5 ml-auto flex shrink-0 items-center">
                        <LikeButton quiet label="좋아요" count={review.likeCount} liked={review.liked} onClick={onToggleLike} />
                        <Link to={`${reviewUrl}#comments`} aria-label={`댓글 ${comments}개`} className={`${REACTION_QUIET} text-mb-text`}>
                            <MessageCircle className={REACTION_ICON} aria-hidden="true" />
                            {comments}
                        </Link>
                    </div>
                </div>

                {confirming && (
                    <DeleteConfirm
                        itemLabel={hasReviewText(review) ? '리뷰' : '평가'}
                        loading={busy}
                        onConfirm={onDelete}
                        onCancel={() => setConfirming(false)}
                        returnFocusRef={menuButtonRef}
                        className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1"
                    />
                )}
                <ErrorNotice className="mt-2">{error}</ErrorNotice>
            </article>
            {reporting && <ReportDialog targetType="REVIEW" targetId={review.id} onClose={() => setReporting(false)} />}
            {hiding && (
                <HideDialog
                    targetType="REVIEW"
                    targetId={review.id}
                    noun={hasReviewText(review) ? '리뷰' : '평가'}
                    onHidden={() => onHidden(menuButtonRef.current?.closest('li'))}
                    onClose={() => setHiding(false)}
                />
            )}
        </>
    )
}
