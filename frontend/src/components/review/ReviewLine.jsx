import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/authState'
import { useCardLink } from '../../hooks/useCardLink'
import { coverAt } from '../../utils/coverUrl'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { feedRowOf } from '../../utils/listMotion'
import { formatRating, roundToHalf } from '../../utils/rating'
import { reviewExcerpt } from '../../utils/reviewExcerpt'
import { previewTargetOf } from '../../utils/reviewPreview'
import { reviewSubject } from '../../utils/reviewSubject'
import { hasReviewText } from '../../utils/reviewText'
import { authorName } from '../../utils/userName'
import { contentMenuItems } from '../content/contentMenu'
import { DeleteConfirm } from '../content/OwnerActions'
import ReactionRow from '../content/ReactionRow'
import HideDialog from '../content/HideDialog'
import ReportDialog from '../content/ReportDialog'
import { Avatar, ErrorNotice, OperatorBadge, OverflowMenu, Skeleton, SubjectArt, SubjectSubline, UserLink } from '../ui'
import StarIcon from '../ui/StarIcon'
import PreviewButton from './PreviewButton'

const ART_SIZE = 'h-16 w-16 md:h-[104px] md:w-[104px]'

// 리뷰 탐색의 낮은 한 줄: 커버 | 곡과 별점 → 글(가장 크게) → 작성자와 반응. 짧은 글이 많아 글을 앞세우고 나머지는 한 줄씩.
// 긴 글은 두세 줄까지만 보이고 상세에서 이어 읽음. 빈 곳을 누르면 리뷰 상세.
// props는 FeedReview와 같아 FeedItem이 둘 중 하나로 그림
export default function ReviewLine({ review, isOwner = false, showAuthor = true, busy = false, error = '', now, onToggleLike, onEdit, onDelete, onHidden }) {
    const { user } = useAuth()
    const menuButtonRef = useRef(null)
    const [confirming, setConfirming] = useState(false)
    const [reporting, setReporting] = useState(false)
    const [hiding, setHiding] = useState(false)
    const [mountedAt] = useState(() => Date.now())
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const subject = reviewSubject(review)
    const target = previewTargetOf(review)
    const { title, body, long } = reviewExcerpt(review)
    const rating = formatRating(roundToHalf(review.rating))
    const written = formatRelativeTime(review.createdAt, now ?? mountedAt)
    const menuItems = contentMenuItems({
        user,
        isOwner,
        onEdit,
        onDelete: () => setConfirming(true),
        onReport: () => setReporting(true),
        onHide: () => setHiding(true),
    })
    const art = (
        <SubjectArt
            shape={subject.imageShape}
            name={subject.title}
            src={coverAt(subject.cover, 300)}
            photo={subject.photo}
            className={ART_SIZE}
        />
    )

    return (
        <>
            <article onClick={openReview} className="flex cursor-pointer gap-3.5 py-5 md:gap-6 md:py-6">
                <div className={`relative shrink-0 ${ART_SIZE}`}>
                    {subject.to ? <Link to={subject.to} tabIndex={-1} aria-hidden="true" className="block">{art}</Link> : art}
                    {/* 들을 수 있는지는 눌러 보거나 올려야 알 수 있어 일단 보이고, 없다고 확인되면 감춤 */}
                    {target && (
                        <PreviewButton
                            target={target}
                            title={subject.title}
                            className="!absolute -bottom-1 -right-1 ring-2 ring-mb-bg max-md:!h-8 max-md:!w-8 max-md:before:!-inset-1.5 md:bottom-2 md:right-2 md:ring-1 md:ring-black/10 [&[aria-disabled=true]:not(:focus)]:hidden"
                        />
                    )}
                </div>

                <div className="min-w-0 flex-1">
                    <div className="flex h-6 items-center gap-2">
                        {/* 자리가 모자라면 아티스트부터 줄여 곡명을 더 길게 남김 */}
                        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-mb-text-2">
                            <span className="mb-hit-box min-w-0 shrink truncate">
                                {subject.to
                                    ? <Link to={subject.to} className="mb-hit rounded font-semibold text-mb-text hover:underline">{subject.title}</Link>
                                    : <span className="font-semibold text-mb-text">{subject.title}</span>}
                            </span>
                            <span aria-hidden="true">·</span>
                            <SubjectSubline subject={subject} className="min-w-12 shrink-[6] truncate" />
                        </div>
                        <span role="img" aria-label={`5점 만점에 ${rating}점`} className="inline-flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums text-mb-text">
                            <StarIcon fill={1} className="h-[15px] w-[15px]" />
                            {rating}
                        </span>
                        <OverflowMenu label="리뷰 메뉴" items={menuItems} buttonRef={menuButtonRef} className="-my-2.5 -ml-2 -mr-3" />
                    </div>

                    <Link
                        to={reviewUrl}
                        className={`mt-1.5 rounded text-mb-text break-keep [overflow-wrap:anywhere] hover:underline ${long
                            ? 'line-clamp-3 text-body font-medium leading-[1.6] md:text-lead md:leading-[1.6]'
                            : 'line-clamp-3 text-lead font-bold leading-[1.4] tracking-[-0.02em] md:text-stat md:leading-[1.4]'}`}
                    >
                        {title}
                    </Link>
                    {body && <p className="mt-1.5 line-clamp-2 text-body leading-[1.6] text-mb-text-2 break-keep [overflow-wrap:anywhere]">{body}</p>}

                    <div className="mt-2 flex items-center justify-between gap-2 md:mt-2.5">
                        <div className="flex min-w-0 items-center gap-2 text-sm text-mb-text-2">
                            {showAuthor && (
                                <>
                                    {/* 아주 좁은 화면은 이름이 잘리지 않도록 아바타 생략 */}
                                    <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full max-[379px]:hidden">
                                        <Avatar name={authorName(review.username)} path={review.avatarPath} operator={review.operator} size={22} />
                                    </UserLink>
                                    <span className="mb-hit-box min-w-0 truncate">
                                        <UserLink userId={review.userId} username={review.username} className="mb-hit font-semibold text-mb-text hover:underline">
                                            {authorName(review.username)}
                                        </UserLink>
                                    </span>
                                    {review.operator && <OperatorBadge />}
                                </>
                            )}
                            {written && <time dateTime={review.createdAt} title={formatDateTime(review.createdAt)} className="shrink-0">{written}</time>}
                        </div>
                        {/* 좁은 화면은 작성자 줄에 함께 놓이므로 아이콘을 14px 글자에 맞춰 줄임 */}
                        <ReactionRow
                            url={reviewUrl}
                            likeCount={review.likeCount}
                            liked={review.liked}
                            commentCount={review.commentCount}
                            onToggleLike={onToggleLike}
                            shareClassName="max-sm:hidden"
                            className="-mr-2.5 shrink-0 max-sm:gap-0 max-md:[&_svg]:h-4 max-md:[&_svg]:w-4"
                        />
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
                </div>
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

export function ReviewLineSkeleton({ count = 5 }) {
    return (
        <div className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: count }, (_, index) => (
                <div key={index} className="flex gap-3.5 py-5 md:gap-6 md:py-6">
                    <Skeleton containerClassName={`block shrink-0 leading-none ${ART_SIZE}`} height="100%" borderRadius={10} />
                    <div className="min-w-0 flex-1">
                        <Skeleton width="45%" height={14} />
                        <Skeleton width="70%" containerClassName="mt-2.5 block" height={22} />
                        <Skeleton width={150} containerClassName="mt-4 block" height={16} />
                    </div>
                </div>
            ))}
        </div>
    )
}
