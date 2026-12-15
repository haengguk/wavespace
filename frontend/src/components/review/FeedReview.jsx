import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { useCardLink } from '../../hooks/useCardLink'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { formatRating, roundToHalf } from '../../utils/rating'
import { reviewSubject } from '../../utils/reviewSubject'
import { hasReviewText } from '../../utils/reviewText'
import { authorName } from '../../utils/userName'
import { contentMenuItems } from '../content/contentMenu'
import LikeButton from '../content/LikeButton'
import { DeleteConfirm } from '../content/OwnerActions'
import { REACTION_QUIET } from '../content/reactionClass'
import ReportDialog from '../content/ReportDialog'
import { Avatar, ErrorNotice, ExpandableComment, OverflowMenu, RatingLine, UserLink } from '../ui'
import SubjectRow from './SubjectRow'

// 피드 한 줄: 작성자 줄 → 곡·앨범·아티스트 행 → 리뷰 제목·별점·본문 → 반응. 모두 같은 왼쪽 선에서 시작하고 구분선은 FeedList가 맡음.
// 빈 곳을 누르면 리뷰 상세, 안쪽 링크·단추는 각자 동작. showAuthor를 끄면 첫 줄은 날짜와 메뉴만
export default function FeedReview({ review, isOwner = false, showAuthor = true, busy = false, error = '', now, onToggleLike, onEdit, onDelete }) {
    const { user } = useAuth()
    const menuButtonRef = useRef(null)
    const [confirming, setConfirming] = useState(false)
    const [reporting, setReporting] = useState(false)
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const subject = reviewSubject(review)
    const comment = (review.comment || '').trim()
    const likeCount = review.likeCount || 0
    const commentCount = review.commentCount || 0
    const written = formatRelativeTime(review.createdAt, now)

    const menuItems = contentMenuItems({
        user,
        isOwner,
        onEdit,
        onDelete: () => setConfirming(true),
        onReport: () => setReporting(true),
    })

    return (
        <>
            <article onClick={openReview} className="cursor-pointer py-6">
                <div className="flex h-7 items-center gap-2">
                    {showAuthor && (
                        <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full">
                            <Avatar name={authorName(review.username)} path={review.avatarPath} size={28} />
                        </UserLink>
                    )}
                    <div className="flex min-w-0 flex-1 items-center gap-x-1.5 text-sm text-mb-text-2">
                        {showAuthor && (
                            <span className="mb-hit-box min-w-0 truncate">
                                <UserLink userId={review.userId} username={review.username} className="mb-hit font-semibold text-mb-text hover:underline">
                                    {authorName(review.username)}
                                </UserLink>
                            </span>
                        )}
                        {written && (
                            <>
                                {showAuthor && <span aria-hidden="true">·</span>}
                                <Link to={reviewUrl} className="mb-hit shrink-0 rounded hover:text-mb-text hover:underline">
                                    <time dateTime={review.createdAt} title={formatDateTime(review.createdAt)}>{written}</time>
                                </Link>
                            </>
                        )}
                    </div>
                    <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-2 -mr-3" />
                </div>

                <SubjectRow source={review} subject={subject} className="mt-3.5" />

                {/* 글자 제목이 없으면 링크 안이 별 대체 문구뿐이라 목적지를 앞에 붙인 이름 지정 */}
                <Link
                    to={reviewUrl}
                    aria-label={review.headline ? undefined : `리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점`}
                    className="mb-hit mt-3.5 block rounded text-mb-text"
                >
                    {review.headline && <p className="max-w-[65ch] text-base font-[650] leading-snug [overflow-wrap:anywhere]">{review.headline}</p>}
                    <RatingLine value={review.rating} size="sm" className={`flex ${review.headline ? 'mt-2' : ''}`} />
                </Link>
                {/* 접힌 다섯 줄에서만 문단 사이 빈 줄을 줄이고, 펼치면 쓴 그대로 */}
                {comment !== '' && (
                    <ExpandableComment
                        text={comment}
                        excerpt={comment.replace(/\n\s*\n/g, '\n')}
                        lines={5}
                        className="mt-2.5 max-w-[65ch] whitespace-pre-wrap text-body leading-[1.6] text-mb-text [overflow-wrap:break-word]"
                    />
                )}

                <div className="mt-3.5 flex items-center gap-5 text-mb-text-2">
                    <LikeButton quiet label="좋아요" count={likeCount} liked={review.liked} onClick={onToggleLike} />
                    <Link to={`${reviewUrl}#comments`} aria-label={`댓글 ${commentCount}개`} className={REACTION_QUIET}>
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        {commentCount}
                    </Link>
                </div>

                {confirming && (
                    <DeleteConfirm
                        itemLabel={hasReviewText(review) ? '리뷰' : '평가'}
                        loading={busy}
                        onConfirm={onDelete}
                        onCancel={() => setConfirming(false)}
                        returnFocusRef={menuButtonRef}
                        className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1"
                    />
                )}
                <ErrorNotice className="mt-2">{error}</ErrorNotice>
            </article>
            {reporting && <ReportDialog targetType="REVIEW" targetId={review.id} onClose={() => setReporting(false)} />}
        </>
    )
}
