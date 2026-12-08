import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Headphones, MessageSquare } from 'lucide-react'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentSection from '../components/content/CommentSection'
import CopyLinkButton from '../components/content/CopyLinkButton'
import LikeButton from '../components/content/LikeButton'
import OwnerActions from '../components/content/OwnerActions'
import ReportButton from '../components/content/ReportButton'
import ReviewSideLists from '../components/review/ReviewSideLists'
import ReviewTargetCard from '../components/review/ReviewTargetCard'
import { Avatar, BackButton, Button, EmptyState, ErrorNotice, RatingStars, ReviewDialog, Skeleton, UserLink } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { formatDate } from '../utils/formatDate'
import { formatListenDate } from '../utils/listenDate'
import { logError } from '../utils/logError'
import { formatRating } from '../utils/rating'
import { SUBJECT_KIND_LABEL, reviewTargetPath } from '../utils/reviewSubject'

const SHELL = 'mx-auto max-w-[1200px] px-4 pb-8 md:px-6 md:pb-16'
const WITHDRAWN_NAME = '탈퇴한 사용자'
// 곡은 대화상자 기본 안내 사용
const PLACEHOLDERS = {
    ALBUM: '이 앨범에 대한 생각을 남겨 주세요.',
    ARTIST: '이 아티스트에 대한 생각을 남겨 주세요.',
}

// 리뷰가 바뀌면 상태를 새로 시작하도록 번호를 key로 씀.
export default function ReviewDetailPage() {
    const { reviewId } = useParams()
    return <ReviewDetailView key={reviewId} reviewId={reviewId} />
}

function ReviewDetailSkeleton() {
    return (
        <div className={`${SHELL} pt-8`} aria-busy="true">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-8">
                <div className="lg:col-start-2 lg:row-start-1">
                    <Skeleton height={248} borderRadius={8} />
                </div>
                <div className="lg:col-start-1 lg:row-start-1">
                    <Skeleton height={48} width="45%" />
                    <Skeleton height={20} width={120} className="mt-4" />
                    <Skeleton height={20} count={3} className="mt-3" />
                </div>
            </div>
        </div>
    )
}

function ReviewDetailView({ reviewId }) {
    const navigate = useNavigate()
    const location = useLocation()
    const toast = useToast()
    const { user } = useAuth()

    const valid = /^\d+$/.test(reviewId)
    const [review, setReview] = useState(null)
    const [loadError, setLoadError] = useState(valid ? '' : 'notfound')
    const [dialogOpen, setDialogOpen] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [actionError, setActionError] = useState('')
    const hasReviewRef = useRef(false)
    const likePendingRef = useRef(false)
    const pendingToastRef = useRef('')

    const authorName = review?.author?.username ?? WITHDRAWN_NAME
    useDocumentTitle(review ? `${authorName}의 ${review.target.title} 리뷰` : '리뷰')

    const fetchReview = useCallback(async () => {
        try {
            const res = await api.get(`/api/reviews/${reviewId}`)
            setReview(res.data)
            hasReviewRef.current = true
            setLoadError('')
        } catch (error) {
            logError('리뷰를 불러오지 못했습니다.', error)
            // 이미 보여 주는 중이면 갱신 실패로 화면을 바꾸지 않음
            if (!hasReviewRef.current) {
                setLoadError([400, 404].includes(error.response?.status) ? 'notfound' : 'failed')
            }
        }
    }, [reviewId])

    useEffect(() => {
        if (valid) fetchReview()
    }, [valid, fetchReview])

    if (!review && !loadError) return <ReviewDetailSkeleton />

    if (!review) {
        const failed = loadError === 'failed'
        return (
            <div className={`${SHELL} pt-10`}>
                {/* RouteFocus가 포커스를 옮길 제목 */}
                <h1 className="sr-only">리뷰</h1>
                <EmptyState
                    title={failed ? '리뷰를 불러오지 못했습니다' : '리뷰를 찾을 수 없습니다'}
                    description={failed ? '네트워크 상태를 확인하고 다시 시도해 주세요.' : '삭제되었거나 주소가 잘못되었습니다.'}
                    actionLabel={failed ? '다시 시도' : '음악 찾기'}
                    actionTo={failed ? undefined : '/songs'}
                    onAction={failed ? () => { setLoadError(''); fetchReview() } : undefined}
                />
            </div>
        )
    }

    const { target, author } = review
    const targetPath = reviewTargetPath(target)
    const isOwner = Boolean(user?.username) && user.username === author?.username
    const hasText = Boolean(review.comment?.trim())

    const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(targetPath))

    const handleLike = async () => {
        if (!user) {
            navigate('/login', { state: { from: location } })
            return
        }
        if (likePendingRef.current) return
        likePendingRef.current = true
        const previous = review
        setActionError('')
        setReview((current) => ({
            ...current,
            liked: !current.liked,
            likeCount: Math.max(current.likeCount + (current.liked ? -1 : 1), 0),
        }))
        try {
            await api.post(`/api/reviews/${reviewId}/like`)
            fetchReview()
        } catch (error) {
            logError('리뷰 좋아요에 실패했습니다.', error)
            setActionError('좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setReview(previous)
        } finally {
            likePendingRef.current = false
        }
    }

    const submitEdit = async (rating, comment, listen, headline) => {
        try {
            await api.put(`/api/reviews/${reviewId}`, { rating, headline, comment })
        } catch (error) {
            logError('리뷰를 수정하지 못했습니다.', error)
            return error.response?.data?.message || '리뷰를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
        fetchReview()
        pendingToastRef.current = '리뷰를 수정했습니다'
        return ''
    }

    const handleDelete = async () => {
        setDeleting(true)
        setActionError('')
        try {
            await api.delete(`/api/reviews/${reviewId}`)
            toast('리뷰를 삭제했습니다')
            navigate(targetPath, { replace: true })
        } catch (error) {
            logError('리뷰를 삭제하지 못했습니다.', error)
            setActionError(error.response?.data?.message || '리뷰를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setDeleting(false)
            setConfirmDelete(false)
        }
    }

    return (
        <div className={`${SHELL} pt-2 md:pt-6`}>
            <BackButton onClick={goBack} />

            <div className="mt-1 grid grid-cols-1 gap-4 md:mt-2 md:gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-x-8">
                <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">
                    <article className="rounded-lg border border-mb-border/80 bg-mb-surface p-4 sm:p-6">
                        {/* 리뷰 카드와 같은 머리: 큰 아바타 옆에 작성자 / 작성일 두 줄을 가운데 맞춤 */}
                        <div className="flex items-center gap-3">
                            <UserLink decorative userId={author?.id} username={author?.username} className="shrink-0 rounded-full">
                                <Avatar name={authorName} path={author?.avatarPath} size={56} />
                            </UserLink>
                            <div className="min-w-0">
                                <h1 className="text-base leading-snug text-mb-text-2 [overflow-wrap:anywhere]">
                                    <UserLink userId={author?.id} username={author?.username} className="font-semibold text-mb-text hover:underline">{authorName}</UserLink>
                                    님의 리뷰
                                </h1>
                                <p className="mt-0.5 text-sm text-mb-text-2">
                                    <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time> 작성
                                    {review.updatedAt && <span> · 수정됨</span>}
                                </p>
                            </div>
                        </div>

                        {review.listening && (
                            <p className="mt-3 flex items-center gap-1.5 text-sm text-mb-text-2">
                                <Headphones className="h-4 w-4 shrink-0" aria-hidden="true" />
                                {review.listening.count > 1
                                    ? `${review.listening.count}번 들음 · 마지막 ${formatListenDate(review.listening.lastListenedOn)}`
                                    : `${formatListenDate(review.listening.lastListenedOn)}에 들음`}
                            </p>
                        )}

                        {review.headline && (
                            <h2 className="mt-4 text-xl font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{review.headline}</h2>
                        )}
                        <div className={`${review.headline ? 'mt-2' : 'mt-4'} flex items-center gap-3`}>
                            <RatingStars value={review.rating} />
                            <span aria-hidden="true">
                                <b className="font-semibold text-mb-text">{formatRating(review.rating)}</b>
                                <span className="text-mb-text-2"> / 5</span>
                            </span>
                        </div>

                        {hasText ? (
                            <p className="mt-4 max-w-[68ch] whitespace-pre-line text-base leading-[1.7] text-mb-text [overflow-wrap:anywhere]">{review.comment}</p>
                        ) : (
                            <p className="mt-4 text-base text-mb-text-2">별점만 남긴 평가입니다</p>
                        )}

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-mb-border pt-3">
                            <div className="-ml-2 flex flex-wrap items-center gap-1">
                                <LikeButton
                                    label="좋아요"
                                    count={review.likeCount}
                                    liked={review.liked}
                                    onClick={handleLike}
                                />
                                <Button variant="ghost" size="sm" to="#comments" replace>
                                    <MessageSquare className="h-4 w-4" aria-hidden="true" />
                                    댓글 {review.commentCount}
                                </Button>
                                <CopyLinkButton />
                            </div>
                            {isOwner ? (
                                <OwnerActions
                                    itemLabel="리뷰"
                                    confirming={confirmDelete}
                                    loading={deleting}
                                    onEdit={() => setDialogOpen(true)}
                                    onRequestDelete={() => setConfirmDelete(true)}
                                    onConfirmDelete={handleDelete}
                                    onCancelDelete={() => setConfirmDelete(false)}
                                />
                            ) : (
                                <ReportButton targetType="REVIEW" targetId={review.id} />
                            )}
                        </div>
                        <ErrorNotice className="mt-2">{actionError}</ErrorNotice>
                    </article>

                    <CommentSection
                        baseUrl={`/api/reviews/${reviewId}`}
                        reportType="REVIEW_COMMENT"
                        count={review.commentCount}
                        onChanged={fetchReview}
                    />
                </div>

                <ReviewTargetCard target={target} className="row-start-1 lg:col-start-2 lg:row-start-1 lg:self-start" />
                <ReviewSideLists review={review} className="lg:col-start-2 lg:row-start-2" />
            </div>

            {dialogOpen && (
                <ReviewDialog
                    title="평가 수정"
                    target={{
                        shape: target.type === 'ARTIST' ? 'round' : 'square',
                        cover: target.imageUrl?.replace('100x100', '300x300'),
                        photo: target.artistImage,
                        title: target.title,
                        sub: [target.type !== 'ARTIST' ? target.artist : null, SUBJECT_KIND_LABEL[target.type] ?? '곡', target.releaseYear].filter(Boolean).join(' · '),
                    }}
                    placeholder={PLACEHOLDERS[target.type]}
                    initialRating={Number(review.rating) || 0}
                    initialHeadline={review.headline || ''}
                    initialComment={review.comment || ''}
                    submitLabel="저장"
                    onSubmit={submitEdit}
                    onClose={() => {
                        setDialogOpen(false)
                        // 모달이 닫힌 뒤에 띄워야 배경막 아래에 가려지지 않음
                        if (pendingToastRef.current) {
                            toast(pendingToastRef.current)
                            pendingToastRef.current = ''
                        }
                    }}
                />
            )}
        </div>
    )
}
