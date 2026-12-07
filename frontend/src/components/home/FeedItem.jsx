import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDate } from '../../utils/formatDate'
import { formatRating, roundToHalf } from '../../utils/rating'
import { Avatar, RatingStars, SubjectArt, SubjectSubline, UserLink } from '../ui'
import CommentLink from '../content/CommentLink'
import LikeButton from '../content/LikeButton'
import useLikeToggle from '../../hooks/useLikeToggle'
import { reviewSubject } from '../../utils/reviewSubject'
import PreviewButton from '../review/PreviewButton'
import { useCardLink } from '../../hooks/useCardLink'
import { previewTargetOf } from '../../utils/reviewPreview'

function Actions({ children, createdAt }) {
    return (
        <div className="-ml-2 mt-3 flex flex-wrap items-center gap-x-1 gap-y-1">
            {children}
            <span className="ml-auto text-sm text-mb-text-2">{formatDate(createdAt)}</span>
        </div>
    )
}

// 본문이 다섯 줄을 넘으면 아래를 흐리게 자르고 전체 리뷰로 가는 더 보기 표시
function useOverflow(text) {
    const ref = useRef(null)
    const [overflowing, setOverflowing] = useState(false)
    useLayoutEffect(() => {
        const node = ref.current
        if (!node) return undefined
        const check = () => setOverflowing(node.scrollHeight > node.clientHeight + 1)
        check()
        const observer = new ResizeObserver(check)
        observer.observe(node)
        return () => observer.disconnect()
    }, [text])
    return [ref, overflowing]
}

// 무엇을 평가했는지 위에 두고, 카드 빈 곳 어디를 눌러도 리뷰 상세로 이동.
// 제목·별점·본문 링크는 키보드와 가운데 클릭용으로 유지
function ReviewItem({ item }) {
    const { actor, review } = item
    const subject = reviewSubject(review)
    const reviewUrl = `/reviews/${review.id}`
    const openReview = useCardLink(reviewUrl)
    const previewTarget = previewTargetOf(review)
    const text = review.comment?.trim()
    const [excerptRef, overflowing] = useOverflow(text)
    const [like, toggleLike] = useLikeToggle(`/api/reviews/${review.id}/like`, review.liked, review.likeCount, '좋아요를 반영하지 못했습니다.')

    return (
        <article onClick={openReview} className="mb-card-hover rounded-lg bg-mb-surface p-4 sm:p-5">
            <div className="flex items-center gap-3">
                <Link to={subject.to} tabIndex={-1} aria-hidden="true" className="shrink-0 rounded">
                    <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover?.replace('100x100', '200x200')} photo={subject.photo} size={56} />
                </Link>
                <div className="min-w-0 flex-1">
                    <Link to={subject.to} className="block truncate rounded font-semibold text-mb-text hover:underline">{subject.title}</Link>
                    <SubjectSubline subject={subject} withKind className="truncate text-sm text-mb-text-2" />
                </div>
                {previewTarget && <PreviewButton target={previewTarget} title={subject.title} />}
            </div>

            {/* 평점만 남긴 평가는 링크 안 글자가 별 대체 문구뿐이라 목적지를 앞에 붙인 이름 지정 */}
            <Link
                to={reviewUrl}
                aria-label={!review.headline && !text ? `리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점` : undefined}
                className="mt-4 block rounded"
            >
                {review.headline && (
                    <h3 className="text-lead font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{review.headline}</h3>
                )}
                <RatingStars value={review.rating} size="sm" className={review.headline ? 'mt-1.5' : ''} />
                {text && (
                    <p
                        ref={excerptRef}
                        className={`mt-2 line-clamp-5 whitespace-pre-wrap text-body leading-relaxed text-mb-text [overflow-wrap:break-word] ${overflowing ? '[mask-image:linear-gradient(to_bottom,#000_55%,transparent)]' : ''}`}
                    >
                        {text}
                    </p>
                )}
            </Link>
            {overflowing && (
                <Link
                    to={reviewUrl}
                    className="mb-press mt-2 flex h-10 items-center justify-center rounded-lg border border-mb-border text-sm font-semibold text-mb-text hover:bg-mb-surface-2"
                >
                    더 보기
                </Link>
            )}

            <div className="mt-4 flex items-center">
                <UserLink userId={actor.id} username={actor.username} className="flex min-w-0 items-center gap-2 font-semibold text-mb-text hover:underline">
                    <Avatar name={actor.username} path={actor.avatarPath} size={28} />
                    <span className="truncate">{actor.username}</span>
                </UserLink>
            </div>
            <Actions createdAt={item.createdAt}>
                <LikeButton label="좋아요" count={like.count} liked={like.liked} onClick={toggleLike} />
                <CommentLink to={`${reviewUrl}#comments`} count={review.commentCount} />
            </Actions>
        </article>
    )
}

export default function FeedItem({ item }) {
    // 피드는 평가만 내려옴. 다른 종류가 섞여 와도 그리지 않음
    if (item.type === 'REVIEW' && item.review) return <ReviewItem item={item} />
    return null
}
