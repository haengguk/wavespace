import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { useApiData } from '../../hooks/useApiData'
import useEnterRow from '../../hooks/useEnterRow'
import useLikes from '../../hooks/useLikes'
import { usePagedList } from '../../hooks/usePagedList'
import useResumeRating from '../../hooks/useResumeRating'
import { LIKE_FAILED } from '../../utils/likes'
import { closeRow } from '../../utils/listMotion'
import { logError } from '../../utils/logError'
import { loginMessage, loginPromptState } from '../../utils/loginPrompt'
import { undoQuickRating } from '../../utils/quickRatingUndo'
import { formatRating } from '../../utils/rating'
import { rateLoginState } from '../../utils/resumeRating'
import { reviewDeletedMessage, reviewSavedMessage } from '../../utils/reviewMessages'
import { hasReviewText } from '../../utils/reviewText'
import useRatingOnlyPeople from '../review/useRatingOnlyPeople'
import { ReviewDialog } from '../ui'

export const ARTIST_REVIEW_SORTS = [
    { key: 'recent', label: '최신순' },
    { key: 'popular', label: '인기순' },
]
const PREVIEW_COUNT = 5
const PAGE_SIZE = 10

// 아티스트 직접 평가의 요약·목록·작성 흐름. 머리 숫자, 홈 미리보기, 리뷰 탭이 같은 상태를 공유.
// artistId(iTunes 아티스트 ID)가 정해지기 전에는 요청 없이 대기. ratingFilter는 리뷰 탭 목록에만 걸고 홈의 인기 리뷰는 그대로.
// 별점만 남긴 사람은 리뷰 탭에만 나오므로 reviewsOpen일 때만 요청
export function useArtistReviews(artistName, artistId, artistImage = null, ratingFilter = null, reviewsOpen = false) {
    const { user } = useAuth()
    const toast = useToast()
    const navigate = useNavigate()
    const location = useLocation()
    const base = artistId ? `/api/artists/${encodeURIComponent(artistName)}` : null
    const query = `artistId=${artistId}`

    const ratings = useApiData(base ? `${base}/ratings?${query}` : null)
    const [sort, setSort] = useState('recent')
    const popular = usePagedList(base ? `${base}/reviews?${query}&hasText=true&sort=popular` : null, PREVIEW_COUNT)
    // 별점 필터는 서버가 거르므로 요청 주소에 넣어, 바뀌면 진행 중 요청을 버리고 그 별점의 첫 페이지부터 다시 받음
    const ratingQuery = ratingFilter == null ? '' : `&rating=${ratingFilter}`
    const list = usePagedList(base ? `${base}/reviews?${query}&hasText=true&sort=${sort}${ratingQuery}` : null, PAGE_SIZE)
    const ratingOnly = useRatingOnlyPeople(base && reviewsOpen ? `${base}/raters/rating-only?${query}` : null, ratings.data, ratingFilter)

    const [dialog, setDialog] = useState(null)
    const [busyId, setBusyId] = useState(null)
    const { withLike, toggleLike } = useLikes()
    const { listRef: reviewRowsRef, enter: enterReview } = useEnterRow()
    const [actionError, setActionError] = useState(null)
    const [quickRatingBusy, setQuickRatingBusy] = useState(false)
    const [quickRatingError, setQuickRatingError] = useState('')
    // 대화상자가 닫힌 뒤 띄울 토스트: { message, action? }
    const pendingToastRef = useRef(null)

    const summary = ratings.data
    const myReview = user ? summary?.myReview ?? null : null
    const reviewCount = summary?.reviewCount ?? 0

    const writeLabel = !user
        ? '로그인하고 평가하기'
        : myReview ? '내 평가 수정' : reviewCount === 0 ? '첫 평가 남기기' : '평가하기'

    // 로그인 후 이 아티스트 화면으로 복귀. 로그인하면 기록이 하나 늘어 한 칸 뒤가 첫 화면이 아니게 되므로 fromDetail은 빼고 넘김
    const loginReturn = location.state?.fromDetail ? { ...location, state: null } : location
    const loginSubject = { title: artistName, photo: artistImage, shape: 'round' }
    // 평가하려던 경우에는 고른 별점까지 넘겨 돌아온 뒤 평가 창에 채움
    const requireRateLogin = (rating) => navigate('/login', { state: rateLoginState(loginReturn, loginSubject, rating) })

    // 더 보기로 읽은 범위를 유지한 채 다시 받음
    const refreshReviews = () => {
        popular.refresh()
        list.refresh()
    }

    const refreshAll = () => {
        ratings.retry()
        refreshReviews()
    }

    // rating은 로그인하고 돌아와 이어서 열 때만. 이미 남긴 평가가 있으면 수정 창에 새로 고른 별점을 채움
    const showDialog = (rating = 0) => {
        if (!base) return
        setDialog(myReview ? { mode: 'edit', review: myReview, rating } : { mode: 'create', rating })
    }

    const openDialog = () => {
        if (user) showDialog()
        else requireRateLogin()
    }

    useResumeRating(Boolean(user) && Boolean(base) && ratings.state !== 'loading', showDialog)

    // 모달이 닫힌 뒤에 띄워야 배경막 아래에 가려지지 않음
    const showPendingToast = () => {
        if (!pendingToastRef.current) return
        toast(pendingToastRef.current.message, { action: pendingToastRef.current.action })
        pendingToastRef.current = null
    }

    const submitReview = async (rating, comment, _listen, headline) => {
        const isEdit = dialog.mode === 'edit'
        let created
        try {
            if (isEdit) {
                await api.put(`/api/reviews/${dialog.review.id}`, { rating, headline, comment })
            } else {
                created = (await api.post(`${base}/reviews?${query}`, { rating, headline, comment })).data
            }
        } catch (error) {
            logError('Artist review submit failed', error)
            return error.response?.data?.message
                || (isEdit ? '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.' : '평가를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        }
        enterReview(isEdit ? dialog.review.id : created?.id)
        refreshAll()
        const withText = hasReviewText({ headline, comment })
        pendingToastRef.current = isEdit
            ? { message: reviewSavedMessage({ edited: true, withText }) }
            : {
                message: reviewSavedMessage({ withText }),
                action: withText && created?.id ? { label: '리뷰 보기', to: `/reviews/${created.id}` } : undefined,
            }
        return ''
    }

    // 히어로 별 클릭 즉시 아티스트 평점 저장 후 토스트에서 리뷰 작성·수정 창으로 연결
    const handleQuickRate = async (rating) => {
        if (!user) {
            requireRateLogin(rating)
            return false
        }
        if (!base || quickRatingBusy) return false
        setQuickRatingBusy(true)
        setQuickRatingError('')
        try {
            if (myReview) {
                const saved = (await api.put(`/api/reviews/${myReview.id}`, {
                    rating,
                    headline: myReview.headline || '',
                    comment: myReview.comment || '',
                })).data
                const prevRating = Number(myReview.rating)
                const undo = () => undoQuickRating({
                    request: () => api.put(`/api/reviews/${myReview.id}`, {
                        rating: prevRating,
                        headline: myReview.headline || '',
                        comment: myReview.comment || '',
                    }),
                    successMessage: '이전 별점으로 되돌렸습니다.',
                    toast,
                    resync: refreshAll,
                    logLabel: 'Artist quick rating undo failed',
                })
                const hasText = hasReviewText(myReview)
                toast(`${formatRating(rating)}점으로 수정했습니다.`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: hasText ? '리뷰 수정' : '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved }),
                    },
                })
            } else {
                const saved = (await api.post(`${base}/reviews?${query}`, {
                    rating,
                    headline: '',
                    comment: '',
                })).data
                const undo = () => undoQuickRating({
                    request: () => api.delete(`/api/reviews/${saved.id}`),
                    successMessage: '별점 기록을 되돌렸습니다.',
                    toast,
                    resync: refreshAll,
                    logLabel: 'Artist quick rating undo failed',
                })
                toast(`${formatRating(rating)}점으로 평가했습니다.`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved }),
                    },
                })
            }
            refreshAll()
            return true
        } catch (error) {
            logError('Artist quick rating failed', error)
            setQuickRatingError(error.response?.data?.message || '별점을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            return false
        } finally {
            setQuickRatingBusy(false)
        }
    }

    const handleDelete = async (reviewId, row = null) => {
        setBusyId(reviewId)
        setActionError(null)
        try {
            const deleting = myReview?.id === reviewId ? myReview : list.items.find((review) => review.id === reviewId)
            await api.delete(`/api/reviews/${reviewId}`)
            await closeRow(row)
            toast(reviewDeletedMessage(hasReviewText(deleting)))
            refreshAll()
        } catch (error) {
            logError('Artist review delete failed', error)
            setActionError({
                key: reviewId,
                message: error.response?.data?.message || '리뷰를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.',
            })
        } finally {
            setBusyId(null)
        }
    }

    // 관리자가 숨긴 뒤 줄을 접고 별점 집계까지 새로 받음
    const handleHidden = async (row) => {
        await closeRow(row)
        refreshAll()
    }

    const handleToggleLike = async (review) => {
        if (!user) {
            navigate('/login', { state: loginPromptState(loginReturn, loginSubject, loginMessage.like('이 리뷰')) })
            return
        }
        setActionError(null)
        const error = await toggleLike(`/api/reviews/${review.id}/like`, review)
        if (!error) return
        logError('Review like failed', error)
        setActionError({ key: review.id, message: LIKE_FAILED })
    }

    const reviewProps = (review) => ({
        review: withLike(review),
        isOwner: Boolean(user) && user.username === review.username,
        mine: review.id === myReview?.id,
        busy: busyId === review.id,
        error: actionError?.key === review.id ? actionError.message : '',
        onToggleLike: () => handleToggleLike(review),
        onEdit: () => setDialog({ mode: 'edit', review }),
        onDelete: (event) => handleDelete(review.id, event.currentTarget.closest('li')),
        onHidden: handleHidden,
    })

    const dialogElement = dialog && (
        <ReviewDialog
            key={`${dialog.mode}-${dialog.review?.id ?? 'new'}`}
            title={dialog.mode === 'edit' ? '평가 수정' : '평가 남기기'}
            target={{
                shape: 'round',
                photo: artistImage,
                title: artistName,
                sub: '아티스트',
            }}
            placeholder="이 아티스트에 대한 생각을 남겨 주세요."
            initialRating={dialog.rating || Number(dialog.review?.rating) || 0}
            initialHeadline={dialog.review?.headline || ''}
            initialComment={dialog.review?.comment || ''}
            submitLabel={dialog.mode === 'edit' ? '저장' : '평가 등록'}
            onSubmit={submitReview}
            onClose={() => {
                setDialog(null)
                showPendingToast()
            }}
        />
    )

    return {
        // 내 평가를 확인하기 전과 저장 뒤 다시 받는 동안. 새 평가 번호를 모른 채 한 번 더 만들지 않게 별점 입력을 잠금
        myReviewPending: !base || (Boolean(user) && ratings.state === 'loading'),
        ratings,
        summary,
        myReview,
        reviewCount,
        ratingOnly,
        writeLabel,
        openDialog,
        handleQuickRate,
        quickRatingBusy,
        // 별점만 남긴 평가는 카드가 없어 삭제 실패를 '내 별점'에서 알림
        quickRatingError: quickRatingError
            || (myReview && !hasReviewText(myReview) && actionError?.key === myReview.id ? actionError.message : ''),
        deleteMyReview: myReview ? () => handleDelete(myReview.id) : undefined,
        myReviewDeleting: Boolean(myReview && busyId === myReview.id),
        sort,
        setSort,
        popular,
        list,
        reviewProps,
        reviewRowsRef,
        dialogElement,
    }
}
