import { lazy, Suspense, useRef, useState } from 'react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import useLikeToggle from '../../hooks/useLikeToggle'
import { logError } from '../../utils/logError'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { reviewDeletedMessage, reviewSavedMessage } from '../../utils/reviewMessages'
import { hasReviewText } from '../../utils/reviewText'
import { reviewSubject } from '../../utils/reviewSubject'
import FeedReview from '../review/FeedReview'

// 수정할 때만 필요해 홈 진입 묶음에서 분리
const ReviewDialog = lazy(() => import('../ui/ReviewDialog'))

// 피드·탐색·프로필 리뷰를 FeedReview 단일 문법으로 렌더링. 좋아요·본인 수정/삭제·타인 신고 지원
function ReviewItem({ item, showAuthor, now }) {
    const { user } = useAuth()
    const toast = useToast()
    const { actor } = item
    // 목록이 현재 시각을 넘기지 않으면 처음 그린 때를 기준으로
    const [mountedAt] = useState(() => Date.now())
    const [edited, setEdited] = useState(null)
    const [deleted, setDeleted] = useState(false)
    const [editing, setEditing] = useState(false)
    const [busy, setBusy] = useState(false)
    const [actionError, setActionError] = useState('')
    // 저장 알림은 수정 창이 닫힌 뒤에 띄움. 열린 창의 배경막 아래에 깔리지 않도록 보류
    const pendingToastRef = useRef('')
    const review = edited ? { ...item.review, ...edited } : item.review
    const subject = reviewSubject(review)
    const [like, toggleLike] = useLikeToggle(`/api/reviews/${review.id}/like`, review.liked, review.likeCount, '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    const isOwner = Boolean(user && ((actor?.id && user.id === actor.id) || (actor?.username && user.username === actor.username)))

    if (deleted) return null

    const submitEdit = async (rating, comment, _listen, headline) => {
        try {
            await api.put(`/api/reviews/${review.id}`, { rating, headline, comment })
        } catch (error) {
            logError('리뷰를 수정하지 못했습니다.', error)
            return error.response?.data?.message || '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
        setEdited({ rating, headline, comment })
        pendingToastRef.current = reviewSavedMessage({ edited: true, withText: hasReviewText({ headline, comment }) })
        notifyReviewSaved()
        return ''
    }

    const closeEditor = () => {
        setEditing(false)
        if (!pendingToastRef.current) return
        toast(pendingToastRef.current)
        pendingToastRef.current = ''
    }

    const handleDelete = async () => {
        setBusy(true)
        setActionError('')
        try {
            await api.delete(`/api/reviews/${review.id}`)
            setDeleted(true)
            toast(reviewDeletedMessage(hasReviewText(review)))
            notifyReviewSaved()
        } catch (error) {
            logError('리뷰를 삭제하지 못했습니다.', error)
            setActionError(error.response?.data?.message || '리뷰를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setBusy(false)
        }
    }

    const cardReview = {
        ...review,
        userId: actor?.id ?? review.userId,
        username: actor?.username ?? review.username,
        avatarPath: actor?.avatarPath ?? review.avatarPath,
        createdAt: item.createdAt ?? review.createdAt,
        liked: like.liked,
        likeCount: like.count,
    }

    return (
        <>
            <FeedReview
                review={cardReview}
                isOwner={isOwner}
                showAuthor={showAuthor}
                busy={busy}
                error={actionError}
                now={now ?? mountedAt}
                onToggleLike={toggleLike}
                onEdit={() => setEditing(true)}
                onDelete={handleDelete}
            />

            {editing && (
                <Suspense fallback={null}>
                    <ReviewDialog
                        title="평가 수정"
                        kind={subject.kind}
                        submitLabel="저장"
                        initialRating={Number(review.rating)}
                        initialHeadline={review.headline || ''}
                        initialComment={review.comment || ''}
                        target={{
                            title: subject.title,
                            sub: subject.sub,
                            cover: subject.cover?.replace('100x100', '300x300'),
                            photo: subject.photo,
                            shape: subject.imageShape,
                        }}
                        onSubmit={submitEdit}
                        onClose={closeEditor}
                    />
                </Suspense>
            )}
        </>
    )
}

// showAuthor: 프로필처럼 모두 한 사람의 글이면 꺼서 날짜만. now: 상대 시각의 기준. 목록에서 한 번만 구해 모든 카드에 같은 값
export default function FeedItem({ item, showAuthor = true, now }) {
    // 피드는 평가만 내려옴. 다른 종류가 섞여 와도 그리지 않음
    if (item.type === 'REVIEW' && item.review) return <ReviewItem item={item} showAuthor={showAuthor} now={now} />
    return null
}
