import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, Star } from 'lucide-react'
import api from '../api/axios'
import BannerPhoto from '../components/artist/BannerPhoto'
import useArtistMedia from '../components/artist/useArtistMedia'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentSection from '../components/content/CommentSection'
import { contentMenuItems } from '../components/content/contentMenu'
import DetailReactions from '../components/content/DetailReactions'
import { DeleteConfirm } from '../components/content/OwnerActions'
import HideDialog from '../components/content/HideDialog'
import ReportDialog from '../components/content/ReportDialog'
import FollowButton from '../components/follow/FollowButton'
import { previewTargetOfItem } from '../components/lists/listItemUtils'
import HeadPreviewButton from '../components/review/HeadPreviewButton'
import ReviewSideLists from '../components/review/ReviewSideLists'
import DetailCoverHead from '../components/song/DetailCoverHead'
import SongVideo from '../components/song/SongVideo'
import { ArtistPhotoCredit, Avatar, BackButton, Button, CoverArt, EmptyState, ErrorNotice, LinkedText, OperatorBadge, OverflowMenu, RatingStars, ReviewDialog, Skeleton, SubjectArt, UserLink } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useLikes from '../hooks/useLikes'
import { rememberChange } from '../hooks/useListSnapshot'
import { coverAt } from '../utils/coverUrl'
import { formatDate } from '../utils/formatDate'
import { isDirectEntry } from '../utils/directEntry'
import { LIKE_FAILED } from '../utils/likes'
import { firstVideo } from '../utils/links'
import { logError } from '../utils/logError'
import { loginMessage, loginPromptState } from '../utils/loginPrompt'
import { artistPhotoUrl, hasArtistMedia } from '../utils/commons'
import { PHOTO_TONE } from '../utils/coverTone'
import { formatAverage, formatRating } from '../utils/rating'
import { hasReviewText } from '../utils/reviewText'
import { reviewDeletedMessage, reviewSavedMessage } from '../utils/reviewMessages'
import { SUBJECT_KIND_LABEL, reviewTargetPath } from '../utils/reviewSubject'
import { WITHDRAWN_NAME } from '../utils/userName'

const SHELL = 'mx-auto max-w-[1200px] px-5 pb-8 md:px-10 md:pb-16'

// 리뷰가 바뀌면 상태를 새로 시작하도록 번호를 key로 씀.
export default function ReviewDetailPage() {
    const { reviewId } = useParams()
    return <ReviewDetailView key={reviewId} reviewId={reviewId} />
}

// 불러온 뒤 화면이 밀리지 않도록 작은 색 머리 높이의 연회색 띠 + 720px | 340px 본문.
// 커버보다 글 묶음이 긴 좁은 폭은 이름이 한 줄인 곡·앨범의 글 묶음 높이를 최소 높이로
function ReviewDetailSkeleton() {
    return (
        <div aria-busy="true">
            <div className="bg-mb-cover">
                <div className="mx-auto flex max-w-[1200px] items-center gap-5 px-5 pb-10 pt-16 md:items-end md:gap-8 md:px-10 md:pb-12 md:pt-[68px] lg:gap-10">
                    <Skeleton width={96} height={96} borderRadius={10} inline containerClassName="flex shrink-0" className="md:!h-40 md:!w-40 lg:!h-[200px] lg:!w-[200px]" />
                    <div className="flex min-h-[179px] min-w-0 flex-1 flex-col justify-center md:min-h-[192px] md:justify-end">
                        <Skeleton height={28} width="50%" />
                        <Skeleton height={18} width="30%" className="mt-3" />
                    </div>
                </div>
            </div>
            <div className="mx-auto mt-10 grid max-w-[1200px] grid-cols-1 gap-x-12 px-5 md:mt-12 md:px-10 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="max-w-[720px]">
                    <Skeleton height={20} width={140} />
                    <Skeleton width="60%" className="mt-4 !h-[33px] md:!h-[42px]" />
                    <div className="mt-6 flex items-center gap-3 border-b border-mb-border pb-5">
                        <Skeleton circle width={40} height={40} inline containerClassName="flex shrink-0" />
                        <Skeleton height={36} width={140} inline containerClassName="flex" />
                    </div>
                    <Skeleton height={20} count={4} className="mt-3" containerClassName="mt-6 block" />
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
    const [savedReview, setReview] = useState(null)
    const { withLike, toggleLike } = useLikes()
    const review = withLike(savedReview)
    const [loadError, setLoadError] = useState(valid ? '' : 'notfound')
    const [dialogOpen, setDialogOpen] = useState(false)
    const [confirmDelete, setConfirmDelete] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [deleteError, setDeleteError] = useState('')
    const [reporting, setReporting] = useState(false)
    const [hiding, setHiding] = useState(false)
    const [actionError, setActionError] = useState('')
    const hasReviewRef = useRef(false)
    const pendingToastRef = useRef('')
    const menuButtonRef = useRef(null)
    const media = useArtistMedia({ image: review?.target.artistImage, banner: review?.target.artistBanner })

    const authorName = review?.author?.username ?? WITHDRAWN_NAME
    useDocumentTitle(review ? `${authorName}님의 ${review.target.title} ${hasReviewText(review) ? '리뷰' : '평가'}` : '리뷰')

    const fetchReview = useCallback(() => api.get(`/api/reviews/${reviewId}`)
        .then((res) => {
            setReview(res.data)
            rememberChange(res.data, { commentCount: res.data.commentCount })
            hasReviewRef.current = true
            setLoadError('')
        })
        .catch((error) => {
            logError('리뷰를 불러오지 못했습니다.', error)
            // 이미 보여 주는 중이면 갱신 실패로 화면을 바꾸지 않음
            if (!hasReviewRef.current) {
                setLoadError([400, 404].includes(error.response?.status) ? 'notfound' : 'failed')
            }
        }), [reviewId])

    useEffect(() => {
        if (valid) fetchReview()
    }, [valid, fetchReview])

    if (!review && !loadError) return <ReviewDetailSkeleton />

    if (!review) {
        const failed = loadError === 'failed'
        return (
            <div className={`${SHELL} pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role={failed ? 'alert' : undefined}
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
    const video = firstVideo(review.comment)
    // 제목·본문 중 하나라도 있으면 리뷰, 별점만이면 평가
    const written = hasReviewText(review)

    const direct = isDirectEntry(location)
    const goBack = () => (direct ? navigate(targetPath) : navigate(-1))

    const handleLike = async () => {
        if (!user) {
            const subject = { title: target.title, cover: target.imageUrl, photo: target.artistImage, shape: target.type === 'ARTIST' ? 'round' : 'square' }
            navigate('/login', { state: loginPromptState(location, subject, loginMessage.like(written ? '이 리뷰' : '이 평가')) })
            return
        }
        setActionError('')
        const error = await toggleLike(`/api/reviews/${reviewId}/like`, review)
        if (!error) return
        logError('리뷰 좋아요에 실패했습니다.', error)
        setActionError(LIKE_FAILED)
    }

    const submitEdit = async (rating, comment, listen, headline) => {
        try {
            await api.put(`/api/reviews/${reviewId}`, { rating, headline, comment })
        } catch (error) {
            logError('리뷰를 수정하지 못했습니다.', error)
            return error.response?.data?.message || '리뷰를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
        fetchReview()
        pendingToastRef.current = reviewSavedMessage({ edited: true, withText: hasReviewText({ headline, comment }) })
        return ''
    }

    // 삭제와 관리자 숨기기 뒤의 공통 정리
    const leaveReview = () => {
        rememberChange(review, { removed: true })
        // 바로 들어온 리뷰의 기록을 대상 화면이 물려받으므로, 거기서도 '뒤로'가 앱 밖으로 나가지 않게 함
        navigate(targetPath, { replace: true, state: direct ? { direct } : undefined })
    }

    const handleDelete = async () => {
        setDeleting(true)
        setDeleteError('')
        try {
            await api.delete(`/api/reviews/${reviewId}`)
            toast(reviewDeletedMessage(hasReviewText(review)))
            leaveReview()
        } catch (error) {
            logError('리뷰를 삭제하지 못했습니다.', error)
            setDeleteError(error.response?.data?.message || '리뷰를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setDeleting(false)
            setConfirmDelete(false)
        }
    }

    const handleFollowChange = (followedByMe) => {
        setReview((current) => ({ ...current, author: { ...current.author, followedByMe } }))
    }

    const menuItems = contentMenuItems({
        user,
        isOwner,
        onEdit: () => setDialogOpen(true),
        onDelete: () => setConfirmDelete(true),
        onReport: () => setReporting(true),
        onHide: () => setHiding(true),
    })
    const kind = SUBJECT_KIND_LABEL[target.type] ?? '곡'
    const isArtist = target.type === 'ARTIST'
    // 머리 색과 머리 이미지는 리뷰 대상의 커버(아티스트는 사진). 배경 사진이 있는 아티스트는 색 대신 배경을 깔고, 사진 없는 아티스트는 그림 없이 연회색 머리
    const artistHasPhoto = isArtist && hasArtistMedia(target.artistImage)
    const headCover = isArtist ? (artistHasPhoto ? artistPhotoUrl(target.artistImage) : null) : coverAt(target.imageUrl, 400)
    const previewTarget = previewTargetOfItem(target)
    const targetMeta = [kind, target.releaseYear].filter(Boolean).join(' · ')

    return (
        <div className="pb-8 md:pb-16">
            <DetailCoverHead
                compact
                cover={headCover}
                tone={media.banner ? PHOTO_TONE : undefined}
                backdrop={media.banner && <BannerPhoto compact banner={media.banner} src={media.bannerSrc} onError={media.failBanner} />}
                label={`${written ? '리뷰한' : '평가한'} ${kind}`}
                top={<BackButton onClick={goBack} label={direct ? target.title : '뒤로'} />}
                art={(isArtist ? artistHasPhoto : true) && (
                    <Link to={targetPath} tabIndex={-1} aria-hidden="true" className={`block ${isArtist ? 'rounded-full' : 'rounded-[10px]'}`}>
                        {isArtist
                            ? <SubjectArt shape="round" name={target.title} photo={target.artistImage} priority className="w-full" />
                            : <CoverArt src={headCover} alt="" priority shadow="mb-cover-lift-head" className="w-full" />}
                    </Link>
                )}
                // 대상은 맥락이라 둘 다 머리 선 버튼. 주인공인 리뷰 글보다 앞서지 않게 함
                actions={(
                    <div className="flex flex-wrap gap-2 md:gap-2.5">
                        {previewTarget && <HeadPreviewButton target={previewTarget} title={target.title} className="max-md:px-3.5" />}
                        <Button variant="coverLine" size="lg" to={targetPath} className="max-md:px-3.5">
                            {kind} 보기
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                    </div>
                )}
            >
                <p className="text-section font-extrabold leading-tight tracking-[-0.03em] text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] md:text-headline">
                    <Link to={targetPath} className="rounded hover:underline">{target.title}</Link>
                </p>
                {!isArtist && target.artist && (
                    <Link
                        to={`/artists/${encodeURIComponent(target.artist)}`}
                        className="mb-more mt-1.5 inline-flex items-center gap-0.5 rounded text-body font-bold text-mb-text hover:underline md:text-lead"
                    >
                        {target.artist}
                        <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                    </Link>
                )}
                {targetMeta && <p className="mt-1 text-sm text-mb-text-2 md:text-body">{targetMeta}</p>}
                <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-sm text-mb-text-2">
                    커뮤니티 평균
                    {target.reviewCount > 0 ? (
                        <>
                            <Star className="h-3.5 w-3.5 fill-current text-mb-text" aria-hidden="true" />
                            <span><b className="font-semibold text-mb-text">{formatAverage(target.averageRating)}</b> / 5 · 평가 <b className="font-semibold text-mb-text">{target.reviewCount}</b></span>
                        </>
                    ) : (
                        <span>없음</span>
                    )}
                </p>
            </DetailCoverHead>

            <div className="mx-auto max-w-[1200px] px-5 md:px-10">
                <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-14 md:mt-12 lg:grid-cols-[minmax(0,1fr)_340px]">
                    {/* 리뷰 글이 주인공. 읽기 폭 720px */}
                    <div className="min-w-0 max-w-[720px]">
                        {/* 별점 → 제목 → 작성자 → 본문. 별점만 남긴 평가는 별을 키워 앞세움. 제목이 없으면 h1은 보조기기용 */}
                        <article>
                            {!review.headline && <h1 className="sr-only">{authorName}님의 {target.title} {written ? '리뷰' : '평가'}</h1>}
                            {written ? (
                                <p className="flex items-center gap-2.5">
                                    <RatingStars value={review.rating} />
                                    <span aria-hidden="true" className="text-lead font-bold leading-none tabular-nums text-mb-text">{formatRating(review.rating)}</span>
                                </p>
                            ) : (
                                <p className="flex items-center gap-3">
                                    <RatingStars value={review.rating} size="lg" className="!gap-1" />
                                    <span aria-hidden="true" className="text-section font-bold leading-none tabular-nums text-mb-text">{formatRating(review.rating)}점</span>
                                </p>
                            )}
                            {review.headline && (
                                <h1 className="mt-4 text-headline font-extrabold leading-[1.18] tracking-[-0.035em] text-mb-text break-keep [overflow-wrap:anywhere] [text-wrap:balance] md:text-display-md">{review.headline}</h1>
                            )}

                            <div className={`flex items-center gap-3 mt-6 ${review.headline ? 'border-b border-mb-border pb-5' : ''}`}>
                                <UserLink decorative userId={author?.id} username={author?.username} className="shrink-0 rounded-full">
                                    <Avatar name={authorName} path={author?.avatarPath} operator={author?.operator} size={40} />
                                </UserLink>
                                <div className="min-w-0 flex-1">
                                    <p className="text-body leading-snug [overflow-wrap:anywhere]">
                                        <UserLink userId={author?.id} username={author?.username} className="mb-hit font-semibold text-mb-text hover:underline">{authorName}</UserLink>
                                        {author?.operator && <OperatorBadge className="ml-1.5" />}
                                    </p>
                                    <p className="mt-0.5 text-sm text-mb-text-2">
                                        <time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time>
                                        {review.updatedAt && <span> · 수정됨</span>}
                                    </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    {author && !author.operator && author.username !== WITHDRAWN_NAME && (
                                        <FollowButton
                                            userId={author.id}
                                            username={author.username}
                                            avatarPath={author.avatarPath}
                                            followed={author.followedByMe}
                                            onChange={handleFollowChange}
                                            emphasis="quiet"
                                            size="sm"
                                            className="!min-w-[76px]"
                                        />
                                    )}
                                    <OverflowMenu items={menuItems} buttonRef={menuButtonRef} className="-my-1 -mr-3" />
                                </div>
                            </div>
                            {confirmDelete && (
                                <DeleteConfirm
                                    itemLabel={written ? '리뷰' : '평가'}
                                    loading={deleting}
                                    onConfirm={handleDelete}
                                    onCancel={() => setConfirmDelete(false)}
                                    returnFocusRef={menuButtonRef}
                                    className="-mr-3 mt-2 flex flex-wrap items-center justify-end gap-x-2 gap-y-1"
                                />
                            )}
                            <ErrorNotice className="mt-2">{deleteError}</ErrorNotice>

                            {hasText && (
                                <p className={`${review.headline ? 'mt-6' : 'mt-5'} max-w-[64ch] whitespace-pre-line text-lead leading-[1.82] text-mb-text [overflow-wrap:anywhere]`}><LinkedText text={review.comment} /></p>
                            )}
                            {video && <SongVideo key={video.id} videoId={video.id} start={video.start} title={target.title} className="mt-5 !rounded-[14px]" />}
                            {/* 작성자에게는 이 자리에서 바로 감상을 더하는 길을 둠 */}
                            {!written && (
                                <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
                                    <p className="text-body text-mb-text-2">별점만 남긴 평가입니다.{isOwner && ' 감상을 더하면 리뷰로 쌓입니다.'}</p>
                                    {isOwner && <Button variant="secondary" size="sm" onClick={() => setDialogOpen(true)}>리뷰 쓰기</Button>}
                                </div>
                            )}

                            <DetailReactions
                                likeLabel="좋아요"
                                likeCount={review.likeCount}
                                liked={review.liked}
                                onLike={handleLike}
                                commentCount={review.commentCount}
                                className="mt-7"
                            />
                            <ErrorNotice className="mt-2">{actionError}</ErrorNotice>
                        </article>

                        <CommentSection
                            baseUrl={`/api/reviews/${reviewId}`}
                            reportType="REVIEW_COMMENT"
                            placeholder={author && authorName !== WITHDRAWN_NAME && !isOwner ? `${authorName}님에게 댓글 남기기` : undefined}
                            count={review.commentCount}
                            onChanged={fetchReview}
                        />
                    </div>

                    <ReviewSideLists review={review} />
                </div>
                <ArtistPhotoCredit image={media.photo} banner={media.banner} className="mt-14" />
            </div>

            {reporting && <ReportDialog targetType="REVIEW" targetId={review.id} onClose={() => setReporting(false)} />}
            {hiding && (
                <HideDialog
                    targetType="REVIEW"
                    targetId={review.id}
                    noun={written ? '리뷰' : '평가'}
                    onHidden={leaveReview}
                    onClose={() => setHiding(false)}
                />
            )}
            {dialogOpen && (
                <ReviewDialog
                    title="평가 수정"
                    target={{
                        shape: target.type === 'ARTIST' ? 'round' : 'square',
                        cover: coverAt(target.imageUrl, 300),
                        photo: target.artistImage,
                        title: target.title,
                        sub: [target.type !== 'ARTIST' ? target.artist : null, SUBJECT_KIND_LABEL[target.type] ?? '곡', target.releaseYear].filter(Boolean).join(' · '),
                    }}
                    kind={target.type}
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
