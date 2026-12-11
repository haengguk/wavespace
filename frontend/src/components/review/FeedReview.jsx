import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, MessageCircle } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { useCardLink } from '../../hooks/useCardLink'
import { formatDate } from '../../utils/formatDate'
import { formatRating, roundToHalf } from '../../utils/rating'
import { previewTargetOf } from '../../utils/reviewPreview'
import { reviewSubject } from '../../utils/reviewSubject'
import { authorName } from '../../utils/userName'
import { contentMenuItems } from '../content/contentMenu'
import { DeleteConfirm } from '../content/OwnerActions'
import ReportDialog from '../content/ReportDialog'
import { Avatar, ErrorNotice, ExpandableComment, LikeIcon, OverflowMenu, RatingLine, RollingNumber, SubjectArt, SubjectSubline, UserLink } from '../ui'
import PreviewButton from './PreviewButton'

// 하단 반응. 글자 높이만 차지해 위 글과 왼쪽 선을 맞추고, 눌림 영역만 사방으로 넓혀 44px를 채움
const REACTION = "mb-press relative inline-flex h-5 items-center gap-1.5 text-sm tabular-nums before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:text-mb-text"

const ROW_LINK = "block truncate rounded text-lead font-bold leading-snug text-mb-text after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

// 곡·앨범·아티스트 행. 제목 링크가 행 전체를 덮고 아티스트 링크와 미리듣기 단추만 그 위층.
// 들을 수 있는지는 iTunes에 물어야 알 수 있어(목록에서 미리 물으면 호출 제한) 일단 보이고, 없다고 확인되면 감춤.
// 초점을 받은 단추는 사라지면 초점을 잃으므로 벗어날 때 감춤
function SubjectRow({ review, subject }) {
    const target = previewTargetOf(review)
    return (
        <div className="relative mt-3.5 flex items-center gap-3.5 md:gap-4">
            <span className={`relative h-[60px] w-[60px] shrink-0 md:h-[72px] md:w-[72px] ${subject.imageShape === 'round' ? 'rounded-full' : 'rounded-[10px]'}`}>
                <SubjectArt
                    shape={subject.imageShape}
                    name={subject.title}
                    src={subject.cover?.replace('100x100', '200x200')}
                    photo={subject.photo}
                    shadow="shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                    className="h-full w-full !ring-0"
                />
                {/* 안쪽 고리는 이미지에 직접 걸면 그림 아래로 깔려, 흰 커버가 바탕에 묻히지 않도록 위에 겹침 */}
                <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-black/[0.08]" />
            </span>
            <div className="min-w-0 flex-1">
                {subject.to
                    ? <Link to={subject.to} className={ROW_LINK}>{subject.title}</Link>
                    : <p className="truncate text-lead font-bold leading-snug text-mb-text">{subject.title}</p>}
                <SubjectSubline subject={subject} withKind className="mt-0.5 truncate text-sm text-mb-text-2" />
            </div>
            {target && <PreviewButton target={target} title={subject.title} variant="round" className="z-10 [&[aria-disabled=true]:not(:focus)]:hidden" />}
        </div>
    )
}

// 피드 한 줄: 작성자 줄 → 곡·앨범·아티스트 행 → 리뷰 제목·별점·본문 → 반응. 모두 같은 왼쪽 선에서 시작하고 구분선은 FeedList가 맡음.
// 빈 곳을 누르면 리뷰 상세, 안쪽 링크·단추는 각자 동작. showAuthor를 끄면 첫 줄은 날짜와 메뉴만
export default function FeedReview({ review, isOwner = false, showAuthor = true, busy = false, error = '', onToggleLike, onEdit, onDelete }) {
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
    const date = formatDate(review.createdAt)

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
                            <UserLink userId={review.userId} username={review.username} className="truncate font-semibold text-mb-text hover:underline">
                                {authorName(review.username)}
                            </UserLink>
                        )}
                        {date && (
                            <>
                                {showAuthor && <span aria-hidden="true">·</span>}
                                <Link to={reviewUrl} className="shrink-0 rounded hover:text-mb-text hover:underline">{date}</Link>
                            </>
                        )}
                    </div>
                    <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-2 -mr-3" />
                </div>

                <SubjectRow review={review} subject={subject} />

                {/* 글자 제목이 없으면 링크 안이 별 대체 문구뿐이라 목적지를 앞에 붙인 이름 지정 */}
                <Link
                    to={reviewUrl}
                    aria-label={review.headline ? undefined : `리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점`}
                    className="mt-3.5 block rounded text-mb-text"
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
                    <button
                        type="button"
                        aria-pressed={Boolean(review.liked)}
                        aria-label={`좋아요 ${likeCount}`}
                        onClick={onToggleLike}
                        className={`${REACTION} ${review.liked ? 'font-semibold text-mb-accent-text' : ''}`}
                    >
                        <LikeIcon icon={Heart} liked={review.liked} className="h-4 w-4" />
                        <RollingNumber value={likeCount} />
                    </button>
                    <Link to={`${reviewUrl}#comments`} aria-label={`댓글 ${commentCount}개`} className={REACTION}>
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        {commentCount}
                    </Link>
                </div>

                {confirming && (
                    <DeleteConfirm
                        itemLabel="리뷰"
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
