import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/authState'
import { useCardLink } from '../../hooks/useCardLink'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { firstVideo } from '../../utils/links'
import { feedRowOf } from '../../utils/listMotion'
import { formatRating, roundToHalf } from '../../utils/rating'
import { reviewSubject } from '../../utils/reviewSubject'
import { hasReviewText } from '../../utils/reviewText'
import { authorName } from '../../utils/userName'
import { contentMenuItems } from '../content/contentMenu'
import { DeleteConfirm } from '../content/OwnerActions'
import ReactionRow from '../content/ReactionRow'
import HideDialog from '../content/HideDialog'
import ReportDialog from '../content/ReportDialog'
import SongVideo from '../song/SongVideo'
import { Avatar, ErrorNotice, ExpandableComment, OperatorBadge, OverflowMenu, RatingLine, UserLink } from '../ui'
import SubjectRow from './SubjectRow'

// 리뷰 한 줄: 작성자 줄 → 곡·앨범·아티스트 행(별점 포함) → 리뷰 제목·본문 → 반응. 모두 같은 왼쪽 선에서 시작하고 구분선은 FeedList가 맡음.
// 빈 곳을 누르면 리뷰 상세, 안쪽 링크·단추는 각자 동작. showAuthor를 끄면 첫 줄은 날짜와 메뉴만.
// 곡·앨범·아티스트 화면처럼 대상이 이미 보이는 목록은 showSubject를 꺼 그 행 자리에 별점만 남김.
// 본문의 주소는 링크, 첫 YouTube 영상은 글과 반응 사이.
// mine은 여러 사람의 리뷰가 섞인 목록에서 내 것을 알리는 '내 리뷰' 표시. now는 상대 시각의 기준이고 없으면 처음 그린 때
export default function FeedReview({ review, isOwner = false, mine = false, showAuthor = true, showSubject = true, busy = false, error = '', now, onToggleLike, onEdit, onDelete, onHidden }) {
    const { user } = useAuth()
    const menuButtonRef = useRef(null)
    const [confirming, setConfirming] = useState(false)
    const [reporting, setReporting] = useState(false)
    const [hiding, setHiding] = useState(false)
    const [mountedAt] = useState(() => Date.now())
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const subject = reviewSubject(review)
    const comment = (review.comment || '').trim()
    const video = firstVideo(comment)
    const written = formatRelativeTime(review.createdAt, now ?? mountedAt)
    const stars = <RatingLine value={review.rating} size="sm" className="shrink-0" />
    // 글자 제목이 없으면 별점이 리뷰 상세 링크를 맡음. 안이 별 대체 문구뿐이라 목적지를 앞에 붙인 이름 지정.
    // z-10은 행 전체를 덮는 곡 링크 위로 올리기
    const rating = review.headline ? stars : (
        <Link
            to={reviewUrl}
            aria-label={`리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점`}
            className="mb-hit z-10 inline-flex shrink-0 rounded"
        >
            {stars}
        </Link>
    )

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
            <article onClick={openReview} className="cursor-pointer py-6">
                <div className="flex h-7 items-center gap-2">
                    {showAuthor && (
                        <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full">
                            <Avatar name={authorName(review.username)} path={review.avatarPath} operator={review.operator} size={28} />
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
                        {showAuthor && review.operator && <OperatorBadge />}
                        {mine && <span className="shrink-0 rounded-full bg-mb-accent px-2 py-0.5 text-xs font-semibold text-mb-accent-ink">내 리뷰</span>}
                        {written && (
                            <>
                                {showAuthor && <span aria-hidden="true">·</span>}
                                <Link to={reviewUrl} className="mb-hit shrink-0 rounded hover:text-mb-text hover:underline">
                                    <time dateTime={review.createdAt} title={formatDateTime(review.createdAt)}>{written}</time>
                                </Link>
                            </>
                        )}
                    </div>
                    {/* 같은 화면에 목록·본문의 '더 보기'가 있어 이름으로 구별 */}
                    <OverflowMenu label="리뷰 메뉴" items={menuItems} buttonRef={menuButtonRef} className="-my-2 -mr-3" />
                </div>

                {showSubject
                    ? <SubjectRow source={review} subject={subject} className="mt-3.5" rating={rating} />
                    : <div className="mt-3 flex">{rating}</div>}

                {review.headline && (
                    <Link to={reviewUrl} className={`mb-hit ${showSubject ? 'mt-4' : 'mt-2.5'} block max-w-[34em] rounded text-section font-extrabold leading-snug tracking-[-0.025em] text-mb-text [overflow-wrap:anywhere]`}>
                        {review.headline}
                    </Link>
                )}
                {/* 접힌 다섯 줄에서만 문단 사이 빈 줄을 줄이고, 펼치면 쓴 그대로 */}
                {comment !== '' && (
                    <ExpandableComment
                        text={comment}
                        excerpt={comment.replace(/\n\s*\n/g, '\n')}
                        lines={5}
                        linkify
                        className={`${review.headline ? 'mt-2' : showSubject ? 'mt-3.5' : 'mt-2.5'} max-w-[65ch] whitespace-pre-wrap text-body leading-[1.6] text-mb-text [overflow-wrap:break-word]`}
                    />
                )}

                {video && <SongVideo key={video.id} videoId={video.id} start={video.start} title={subject.title} className="mt-3 max-w-[390px] !rounded-[12px]" />}

                <ReactionRow
                    url={reviewUrl}
                    likeCount={review.likeCount}
                    liked={review.liked}
                    commentCount={review.commentCount}
                    onToggleLike={onToggleLike}
                />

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
            {hiding && (
                <HideDialog
                    targetType="REVIEW"
                    targetId={review.id}
                    noun={hasReviewText(review) ? '리뷰' : '평가'}
                    onHidden={() => onHidden(feedRowOf(menuButtonRef.current))}
                    onClose={() => setHiding(false)}
                />
            )}
        </>
    )
}
