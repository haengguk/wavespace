import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Heart, MessageSquare } from 'lucide-react'
import OwnerActions from '../content/OwnerActions'
import ReportButton from '../content/ReportButton'
import Avatar from './Avatar'
import ErrorNotice from './ErrorNotice'
import ExpandableComment from './ExpandableComment'
import LikeIcon from './LikeIcon'
import RatingStars from './RatingStars'
import RollingNumber from './RollingNumber'
import SubjectArt from './SubjectArt'
import SubjectSubline from './SubjectSubline'
import UserLink from './UserLink'
import { formatRating, roundToHalf } from '../../utils/rating'
import { artistSubjectPath, reviewSubject } from '../../utils/reviewSubject'
import { useCardLink } from '../../hooks/useCardLink'
import { previewTargetOf } from '../../utils/reviewPreview'
import { authorName } from '../../utils/userName'
import PreviewButton from '../review/PreviewButton'

// 피드 카드에서 본문이 다섯 줄을 넘으면 아래를 흐리게 자르고 상세 링크 표시
function useOverflow(text, enabled) {
    const ref = useRef(null)
    const [overflowing, setOverflowing] = useState(false)
    useLayoutEffect(() => {
        if (!enabled) return undefined
        const node = ref.current
        if (!node) return undefined
        const check = () => setOverflowing(node.scrollHeight > node.clientHeight + 1)
        check()
        const observer = new ResizeObserver(check)
        observer.observe(node)
        return () => observer.disconnect()
    }, [text, enabled])
    return [ref, enabled && overflowing]
}

const formatDate = (value) => {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    const pad = (n) => String(n).padStart(2, '0')
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`
}

// 좋아요와 같은 모양의 하단 동작. 눌림 영역을 위아래로 넓혀 44px를 채움
const ACTION_LINK = "relative inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-mb-text-2 before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"

// 작은 별만으로는 반 별 판독이 어려워 숫자 병기. 읽는 문구는 별의 aria-label이 맡아 숫자는 숨김
function CardRating({ value, className = '' }) {
    return (
        <span className={`inline-flex items-center gap-1.5 ${className}`}>
            <RatingStars value={value} />
            <span aria-hidden="true" className="text-sm font-semibold text-mb-text">{formatRating(roundToHalf(value))}</span>
        </span>
    )
}

// 대상 링크가 묶음 전체를 덮고 아티스트 링크만 그 위로 올림. 링크 대상이 없으면 글자로만
function SubjectHeader({ subject, withKind = false, previewTarget }) {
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
                <SubjectSubline subject={subject} withKind={withKind} className="truncate text-sm text-mb-text-2" />
            </div>
            {/* 대상 링크가 덮은 묶음 위로 올려 단추만 따로 눌림 */}
            {previewTarget && <PreviewButton target={previewTarget} title={subject.title} className="z-10 ml-auto" />}
        </div>
    )
}

// review: { id, username, rating, comment, likeCount, liked, createdAt, song 정보(showSong일 때) }
export default function ReviewCard({
    review,
    showSong = false,
    subjectWithKind = false,
    linkBody = false,
    songTo,
    songTitle,
    songArtist,
    songCover,
    isOwner = false,
    reportable = false,
    busy = false,
    error = '',
    onToggleLike,
    onEdit,
    onDelete,
    id,
}) {
    const [confirming, setConfirming] = useState(false)
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const comment = review.comment || ''
    const trimmedComment = comment.trim()
    const [excerptRef, overflowing] = useOverflow(trimmedComment, linkBody && trimmedComment !== '')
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
        <article id={id} onClick={openReview} className="mb-card-hover rounded-lg border border-mb-border/80 bg-mb-surface p-4 sm:p-5">
            {showSong && <SubjectHeader subject={subject} withKind={subjectWithKind} previewTarget={previewTargetOf(review)} />}

            {/* 작성자 아바타·이름·작성일을 한 줄로 정리해 본문과 별점에 시선 집중 */}
            <div className="flex items-center gap-2.5">
                <UserLink decorative userId={review.userId} username={review.username} className="shrink-0 rounded-full">
                    <Avatar name={authorName(review.username)} path={review.avatarPath} size={32} />
                </UserLink>
                <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm text-mb-text-2">
                    <UserLink userId={review.userId} username={review.username} className="truncate text-body font-semibold text-mb-text hover:underline">
                        {authorName(review.username)}
                    </UserLink>
                    {formatDate(review.createdAt) && (
                        <>
                            <span aria-hidden="true">·</span>
                            <Link
                                to={reviewUrl}
                                className="inline-flex items-center rounded text-sm text-mb-text-2 hover:text-mb-text hover:underline"
                            >
                                {formatDate(review.createdAt)}
                            </Link>
                        </>
                    )}
                </div>
            </div>

            {linkBody ? (
                <>
                    {/* 평점만 남긴 평가는 링크 안 글자가 별 대체 문구뿐이라 목적지를 앞에 붙인 이름 지정 */}
                    <Link
                        to={reviewUrl}
                        aria-label={!review.headline && !trimmedComment ? `리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점` : undefined}
                        className="mt-3 block rounded"
                    >
                        {review.headline && (
                            <p className="font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{review.headline}</p>
                        )}
                        <CardRating value={review.rating} className={review.headline ? 'mt-1.5' : ''} />
                        {trimmedComment !== '' && (
                            <p
                                ref={excerptRef}
                                className={`mt-2 line-clamp-5 whitespace-pre-wrap text-body leading-relaxed text-mb-text [overflow-wrap:break-word] ${overflowing ? '[mask-image:linear-gradient(to_bottom,#000_55%,transparent)]' : ''}`}
                            >
                                {trimmedComment}
                            </p>
                        )}
                    </Link>
                    {overflowing && (
                        <Link
                            to={reviewUrl}
                            className="mb-press mt-2 flex h-11 items-center justify-center rounded-lg border border-mb-border text-sm font-semibold text-mb-text hover:bg-mb-surface-2"
                        >
                            더 보기
                        </Link>
                    )}
                </>
            ) : (
                <>
                    {review.headline && (
                        <p className="mt-3 font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{review.headline}</p>
                    )}
                    <CardRating value={review.rating} className={review.headline ? 'mt-1.5' : 'mt-3'} />
                    {trimmedComment !== '' && <ExpandableComment text={comment} />}
                </>
            )}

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
                        <MessageSquare className="h-4 w-4" aria-hidden="true" />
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
                        itemLabel="리뷰"
                    />
                )}
            </div>

            <ErrorNotice className="mt-2">{error}</ErrorNotice>
        </article>
    )
}
