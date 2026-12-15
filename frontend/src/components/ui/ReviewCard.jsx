import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, MessageCircle } from 'lucide-react'
import OwnerActions from '../content/OwnerActions'
import ReportButton from '../content/ReportButton'
import Avatar from './Avatar'
import ErrorNotice from './ErrorNotice'
import ExpandableComment from './ExpandableComment'
import LikeIcon from './LikeIcon'
import RatingLine from './RatingLine'
import RollingNumber from './RollingNumber'
import SubjectArt from './SubjectArt'
import SubjectSubline from './SubjectSubline'
import UserLink from './UserLink'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { artistSubjectPath, reviewSubject } from '../../utils/reviewSubject'
import { useCardLink } from '../../hooks/useCardLink'
import { previewTargetOf } from '../../utils/reviewPreview'
import { authorName } from '../../utils/userName'
import { hasReviewText } from '../../utils/reviewText'
import PreviewButton from '../review/PreviewButton'

// 좋아요와 같은 모양의 하단 동작. 눌림 영역을 위아래로 넓혀 44px를 채움
const ACTION_LINK = "relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-mb-text-2 before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"

// 대상 링크가 묶음 전체를 덮고 아티스트 링크만 그 위로 올림. 링크 대상이 없으면 글자로만
function SubjectHeader({ subject, previewTarget }) {
    return (
        <div className={`mb-4 flex items-center gap-3 ${subject.to ? 'relative' : ''}`}>
            <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover?.replace('100x100', '200x200')} photo={subject.photo} size={56} />
            <div className="min-w-0">
                {subject.to ? (
                    <Link
                        to={subject.to}
                        className="block truncate rounded font-semibold text-mb-text after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"
                    >
                        {subject.title}
                    </Link>
                ) : (
                    <p className="truncate font-semibold text-mb-text">{subject.title}</p>
                )}
                <SubjectSubline subject={subject} className="truncate text-sm text-mb-text-2" />
            </div>
            {/* 대상 링크가 덮은 묶음 위로 올려 단추만 따로 눌림 */}
            {previewTarget && <PreviewButton target={previewTarget} title={subject.title} className="z-10 ml-auto" />}
        </div>
    )
}

// review: { id, username, rating, comment, likeCount, liked, createdAt, song 정보(showSong일 때) }
// mine: 여러 사람의 리뷰가 섞인 목록에서 내 것을 알리는 '내 리뷰' 표시. 내 리뷰만 모인 목록에서는 넘기지 않음
export default function ReviewCard({
    review,
    showSong = false,
    songTo,
    songTitle,
    songArtist,
    songCover,
    isOwner = false,
    mine = false,
    reportable = false,
    busy = false,
    error = '',
    onToggleLike,
    onEdit,
    onDelete,
    id,
}) {
    const [confirming, setConfirming] = useState(false)
    const [now] = useState(() => Date.now())
    const written = formatRelativeTime(review.createdAt, now)
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const comment = review.comment || ''
    const trimmedComment = comment.trim()
    // songTo·songTitle을 직접 넘기지 않으면 리뷰 자체의 대상 정보(곡·앨범·아티스트) 사용
    const subject = (review.targetType && review.targetType !== 'SONG') || (!songTo && !songTitle)
        ? reviewSubject(review)
        : {
            kind: 'SONG',
            to: songTo,
            title: songTitle,
            sub: songArtist,
            artist: songArtist ? { name: songArtist, to: artistSubjectPath(songArtist) } : null,
            cover: songCover,
            imageShape: 'square',
        }

    return (
        // 카드 빈 곳 어디를 눌러도 리뷰 상세. 안쪽 링크·단추는 useCardLink가 걸러 각자 동작
        <article id={id} onClick={openReview} className="mb-card-hover mb-tile p-4 sm:p-5">
            {showSong && <SubjectHeader subject={subject} previewTarget={previewTargetOf(review)} />}

            {/* 작성자 아바타·이름·작성일을 한 줄로 정리해 본문과 별점에 시선 집중 */}
            <div className="flex items-center gap-2.5">
                <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full">
                    <Avatar name={authorName(review.username)} path={review.avatarPath} size={32} />
                </UserLink>
                <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-mb-text-2">
                    <span className="mb-hit-box min-w-0 truncate">
                        <UserLink userId={review.userId} username={review.username} className="mb-hit text-body font-semibold text-mb-text hover:underline">
                            {authorName(review.username)}
                        </UserLink>
                    </span>
                    {mine && <span className="shrink-0 rounded-md bg-mb-surface-2 px-1.5 py-0.5 text-sm font-semibold leading-tight text-mb-text">내 리뷰</span>}
                    {written && (
                        <>
                            <span aria-hidden="true">·</span>
                            <Link
                                to={reviewUrl}
                                className="mb-hit-under inline-flex items-center rounded text-sm text-mb-text-2 hover:text-mb-text hover:underline"
                            >
                                <time dateTime={review.createdAt} title={formatDateTime(review.createdAt)}>{written}</time>
                            </Link>
                        </>
                    )}
                </div>
            </div>

            {review.headline && (
                <p className="mt-3 font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{review.headline}</p>
            )}
            <RatingLine value={review.rating} className={review.headline ? 'mt-1.5' : 'mt-3'} />
            {trimmedComment !== '' && <ExpandableComment text={comment} />}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {/* 아이콘이 위 본문 왼쪽 선에 맞도록 버튼 안쪽 여백만큼 당김 */}
                <div className="-ml-2 flex items-center gap-1">
                    {onToggleLike ? (
                        <button
                            type="button"
                            aria-pressed={Boolean(review.liked)}
                            onClick={onToggleLike}
                            className={`mb-press relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 ${review.liked ? 'font-semibold text-mb-accent-text' : 'text-mb-text-2'}`}
                        >
                            <LikeIcon icon={Heart} liked={review.liked} className="h-4 w-4" />
                            좋아요 <RollingNumber value={review.likeCount || 0} />
                        </button>
                    ) : (
                        <span className="inline-flex h-9 items-center gap-1.5 px-2 text-sm text-mb-text-2">
                            <Heart className="h-4 w-4" aria-hidden="true" />
                            좋아요 {review.likeCount || 0}
                        </span>
                    )}
                    <Link
                        to={`/reviews/${review.id}#comments`}
                        aria-label={`댓글 ${review.commentCount || 0}개`}
                        className={ACTION_LINK}
                    >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        댓글 {review.commentCount || 0}
                    </Link>
                </div>

                {reportable && !isOwner && <ReportButton targetType="REVIEW" targetId={review.id} />}

                {isOwner && (
                    <OwnerActions
                        confirming={confirming}
                        loading={busy}
                        onEdit={onEdit}
                        onRequestDelete={() => setConfirming(true)}
                        onConfirmDelete={onDelete}
                        onCancelDelete={() => setConfirming(false)}
                        itemLabel={hasReviewText(review) ? '리뷰' : '평가'}
                    />
                )}
            </div>

            <ErrorNotice className="mt-2">{error}</ErrorNotice>
        </article>
    )
}
