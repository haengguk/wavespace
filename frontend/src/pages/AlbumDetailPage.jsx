import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronRight, Clock, Headphones, Link2, ListPlus, Play, Star } from 'lucide-react'
import api from '../api/axios'
import { createListen, listenSavedToast } from '../api/listens'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { toPreviewQueue, usePlayer } from '../context/playerState'
import { useApiData } from '../hooks/useApiData'
import useEnterRow from '../hooks/useEnterRow'
import useLikes from '../hooks/useLikes'
import useListenLater from '../hooks/useListenLater'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery, { BELOW_LG } from '../hooks/useMediaQuery'
import useResumeRating from '../hooks/useResumeRating'
import { coverAt } from '../utils/coverUrl'
import { LIKE_FAILED } from '../utils/likes'
import { closeRow } from '../utils/listMotion'
import { loginMessage, loginPromptState } from '../utils/loginPrompt'
import { rateLoginState } from '../utils/resumeRating'
import { scrollKeyOf } from '../utils/scrollPositions'
import {
    ActionSheet,
    AvatarStack,
    BackButton,
    Button,
    Card,
    CoverArt,
    CoverCard,
    EmptyState,
    ErrorNotice,
    InfoGrid,
    ListenLinks,
    NowPlayingBars,
    PreviewCredit,
    RatingHistogram,
    ReviewCard,
    ReviewDialog,
    SectionHeader,
    SegmentedControl,
    Shelf,
    Skeleton,
    RoundButton,
} from '../components/ui'
import { RatingOnlyLine, RatingOnlyList } from '../components/review/RatingOnlyPeople'
import ReviewRows from '../components/review/ReviewRows'
import useRatingOnlyPeople from '../components/review/useRatingOnlyPeople'
import AlbumTracklist from '../components/song/AlbumTracklist'
import CloseReviewsButton from '../components/song/CloseReviewsButton'
import DetailCoverHead from '../components/song/DetailCoverHead'
import DetailSkeleton from '../components/song/DetailSkeleton'
import HeadActionError from '../components/song/HeadActionError'
import HeadActionRow from '../components/song/HeadActionRow'
import HeadAverage from '../components/song/HeadAverage'
import MetaParts from '../components/song/MetaParts'
import { HEAD_ARTIST, HEAD_META, HEAD_PILL, HEAD_SCORE, HEAD_TITLE } from '../components/song/headClass'
import reviewsHeading from '../components/song/reviewsHeading'
import RatingDistributionCard from '../components/song/RatingDistributionCard'
import RatingFilterChip from '../components/song/RatingFilterChip'
import RatingSummary, { MyRating } from '../components/song/RatingSummary'
import ReviewPrompt from '../components/song/ReviewPrompt'
import useBodyStart from '../components/song/useBodyStart'
import useRatingFilter from '../components/song/useRatingFilter'
import useReviewsFocus from '../components/song/useReviewsFocus'
import AddToListDialog from '../components/lists/AddToListDialog'
import ListenDialog from '../components/listens/ListenDialog'
import RelatedLists from '../components/lists/RelatedLists'
import { isDirectEntry, replacedState } from '../utils/directEntry'
import { logError } from '../utils/logError'
import { deleteQuickRating, undoQuickRating } from '../utils/quickRatingUndo'
import { formatRating, roundToHalf } from '../utils/rating'
import { formatReleaseDate, recordTypeLabel, releaseYear, splitReleaseName } from '../utils/release'
import { hasReviewText } from '../utils/reviewText'
import { quickRatedMessage, reviewDeletedMessage, reviewSavedMessage } from '../utils/reviewMessages'
import { genreLabel } from '../utils/genreLabel'

const SORT_ITEMS = [
    { key: 'createdAt', label: '최신순' },
    { key: 'likeCount', label: '인기순' },
]
const POPULAR_COUNT = 3
// 홈의 인기 리뷰는 글이 있는 리뷰만. 별점만 남긴 평가를 거르고도 3개를 채우도록 좋아요순으로 넉넉히 받음
const POPULAR_POOL = 20
const REVIEW_PAGE_SIZE = 10
const OTHER_ALBUM_COUNT = 6

function PageShell({ children }) {
    return <div className="mx-auto max-w-[1200px] px-5 pb-8 pt-2 md:px-10 md:pb-16 md:pt-6">{children}</div>
}

// 같은 아티스트의 다른 앨범 선반. 불러오지 못하면 조용히 뺌
function OtherAlbums({ artist, albums, className = '' }) {
    if (albums.length === 0) return null

    return (
        <section className={className} aria-labelledby="other-albums-title">
            <h2 id="other-albums-title" className="mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">{artist}의 다른 앨범</h2>
            <Shelf label={`${artist}의 다른 앨범`}>
                {albums.map((album) => {
                    const { title, kind } = splitReleaseName(album.collectionName)
                    const year = album.releaseDate ? new Date(album.releaseDate).getFullYear() : null
                    return (
                        <CoverCard
                            key={album.collectionId}
                            to={`/albums/${album.collectionId}`}
                            cover={coverAt(album.artworkUrl100, 300)}
                            title={title}
                            meta={[kind || '앨범', year].filter(Boolean).join(' · ')}
                        />
                    )
                })}
            </Shelf>
        </section>
    )
}

export default function AlbumDetailPage() {
    const { itunesCollectionId } = useParams()
    const location = useLocation()
    const navigate = useNavigate()
    const { user } = useAuth()
    const toast = useToast()
    const player = usePlayer()
    const [searchParams, setSearchParams] = useSearchParams()
    const tab = searchParams.get('tab') === 'reviews' ? 'reviews' : 'home'

    const album = useApiData(`/api/albums/${itunesCollectionId}`)
    const ratings = useApiData(`/api/albums/${itunesCollectionId}/ratings`)
    const status = useApiData(user ? `/api/albums/${itunesCollectionId}/status` : null)
    const [reviewSort, setReviewSort] = useState('createdAt')
    const [ratingFilter, setRatingFilter] = useRatingFilter()
    // 리뷰 화면의 내 평점은 좁으면 분포 카드 안, 넓으면 옆 칸. 숨긴 쪽에도 별 입력이 남지 않도록 하나만 그림
    const belowLg = useMediaQuery(BELOW_LG)
    const popular = usePagedList(`/api/albums/${itunesCollectionId}/reviews?hasText=true&sort=likeCount`, POPULAR_POOL)
    const popularReviews = popular.items.filter(hasReviewText).slice(0, POPULAR_COUNT)
    // 별점 필터는 서버가 거르므로 요청 주소에 넣어, 바뀌면 진행 중 요청을 버리고 그 별점의 첫 페이지부터 다시 받음
    const ratingQuery = ratingFilter == null ? '' : `&rating=${ratingFilter}`
    const list = usePagedList(tab === 'reviews' ? `/api/albums/${itunesCollectionId}/reviews?hasText=true&sort=${reviewSort}${ratingQuery}` : null, REVIEW_PAGE_SIZE)
    const ratingOnly = useRatingOnlyPeople(
        tab === 'reviews' ? `/api/albums/${itunesCollectionId}/raters/rating-only` : null, ratings.data, ratingFilter)

    const [dialog, setDialog] = useState(null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    const [listenDialogOpen, setListenDialogOpen] = useState(false)
    // '동작 더 보기'를 누른 단추. 열려 있는 동안만 값이 있음
    const [menuAnchor, setMenuAnchor] = useState(null)
    const [busyId, setBusyId] = useState(null)
    const { withLike, toggleLike } = useLikes()
    const { listRef: reviewRowsRef, enter: enterReview } = useEnterRow()
    const [actionError, setActionError] = useState(null)
    // 대화상자가 닫힌 뒤 띄울 토스트: { message, action? }
    const pendingToastRef = useRef(null)
    const [quickRatingBusy, setQuickRatingBusy] = useState(false)
    const [quickRatingError, setQuickRatingError] = useState('')

    const data = album.data
    useDocumentTitle(data
        ? (tab === 'reviews' ? `${splitReleaseName(data.title).title} 리뷰` : `${data.title} · ${data.artist}`)
        : '앨범')
    // 이름만으로 찾으면 제목만 같은 남의 앨범이 섞이므로 아는 경우 아티스트 ID를 함께 보냄
    const artistAlbums = useApiData(data?.artist
        ? `/api/artists/${encodeURIComponent(data.artist)}/albums${data.itunesArtistId ? `?artistId=${data.itunesArtistId}` : ''}`
        : null)
    // 피처링으로 걸린 남의 싱글이 앞자리를 차지하지 않도록 이 아티스트 이름의 발매만, 정규·EP를 싱글보다 앞에
    const otherAlbums = (Array.isArray(artistAlbums.data) ? artistAlbums.data : [])
        .filter((item) => item.collectionId && String(item.collectionId) !== String(itunesCollectionId))
        .filter((item) => (data.itunesArtistId && item.artistId
            ? String(item.artistId) === String(data.itunesArtistId)
            : item.artistName?.toLowerCase() === data.artist?.toLowerCase()))
        .map((item, index) => ({ item, index, single: splitReleaseName(item.collectionName).kind === '싱글' }))
        .sort((a, b) => Number(a.single) - Number(b.single) || a.index - b.index)
        .map(({ item }) => item)
        .slice(0, OTHER_ALBUM_COUNT)

    const myReview = user ? status.data?.myReview ?? null : null
    const listenLater = Boolean(user) && Boolean(status.data?.listenLater)
    const toggleListenLater = useListenLater({
        type: 'ALBUM',
        itunesId: itunesCollectionId,
        on: listenLater,
        show: (next) => status.mutate((prev) => ({ ...prev, listenLater: next })),
        onError: (message) => setActionError(message ? { key: 'panel', message } : null),
    })
    const summary = ratings.data
    // 리뷰 탭은 글 있는 리뷰만이라 별점만 남긴 평가를 뺀 수
    const summaryReviewCount = summary?.writtenReviewCount ?? null

    // 로그인 후 이 앨범으로 돌아오도록 현재 위치를 넘김. 로그인하면 기록이 하나 늘어
    // 한 칸 뒤가 첫 화면이 아니게 되므로 fromDetail은 빼고 넘김
    const loginReturn = location.state?.fromDetail ? { ...location, state: null } : location
    const loginSubject = { title: splitReleaseName(data?.title ?? '').title, cover: data?.imageUrl }
    const requireLogin = (message) => navigate('/login', { state: loginPromptState(loginReturn, loginSubject, message) })
    // 평가하려던 경우에는 고른 별점까지 넘겨 돌아온 뒤 평가 창에 채움
    const requireRateLogin = (rating) => navigate('/login', { state: rateLoginState(loginReturn, loginSubject, rating) })

    const { bodyStartRef, alignBody, alignReturn } = useBodyStart(tab)
    const rememberOpener = useReviewsFocus(tab, bodyStartRef)
    // 탭 줄이 없으므로 뒤로 가기로 돌아오도록 새 기록으로 엶. 별점을 주면 그 별점만.
    // fromDetail은 돌아갈 첫 화면의 스크롤 기록 열쇠
    const openReviews = (rating = null, opener = '인기 리뷰 모두 보기') => {
        rememberOpener(rating == null ? opener : `${formatRating(rating)}점 `)
        alignBody()
        setSearchParams({ tab: 'reviews', ...(rating != null && { rating }) }, { state: { fromDetail: scrollKeyOf(location) } })
    }
    const closeReviews = () => {
        // 주소로 바로 들어왔으면 돌아갈 기록이 없어 지금 기록을 바꿈
        if (location.state?.fromDetail) {
            alignReturn(location.state.fromDetail)
            navigate(-1)
        } else {
            alignBody()
            setSearchParams({}, { replace: true, state: replacedState(location) })
        }
    }

    const direct = isDirectEntry(location)
    const goBack = () => {
        // 외부에서 바로 들어온 경우 되돌아갈 기록이 없으므로 음악 찾기로 이동
        if (direct) {
            navigate('/songs')
        } else {
            navigate(-1)
        }
    }

    // 더 보기로 읽은 범위를 유지한 채 다시 받음
    const refreshReviews = () => {
        popular.refresh()
        list.refresh()
    }

    const refreshAll = () => {
        ratings.retry()
        status.retry()
        refreshReviews()
    }

    // rating은 로그인하고 돌아와 이어서 열 때만. 이미 남긴 평가가 있으면 수정 창에 새로 고른 별점을 채움
    const showReviewDialog = (rating = 0) => {
        setDialog(myReview
            ? { mode: 'edit', review: myReview, allowListen: !hasReviewText(myReview) && !status.data?.listenCount, rating }
            : { mode: 'create', rating })
    }

    const openReviewDialog = () => {
        if (user) showReviewDialog()
        else requireRateLogin()
    }

    useResumeRating(Boolean(user) && Boolean(data) && status.state !== 'loading', showReviewDialog)

    // 모달이 닫힌 뒤에 띄워야 배경막 아래에 가려지지 않음
    const showPendingToast = () => {
        if (!pendingToastRef.current) return
        toast(pendingToastRef.current.message, { action: pendingToastRef.current.action })
        pendingToastRef.current = null
    }

    const submitReview = async (rating, comment, listen, headline) => {
        const isEdit = dialog.mode === 'edit'
        let created
        try {
            if (isEdit) {
                await api.put(`/api/reviews/${dialog.review.id}`, { rating, headline, comment })
                if (listen) {
                    await createListen({
                        type: 'ALBUM',
                        itunesId: Number(itunesCollectionId),
                        listenedOn: listen.listenedOn,
                    })
                }
            } else {
                const listenFields = listen ? { listenedOn: listen.listenedOn } : {}
                created = (await api.post(`/api/albums/${itunesCollectionId}/reviews`, { rating, headline, comment, ...listenFields })).data
            }
        } catch (error) {
            logError('Album review submit failed', error)
            return error.response?.data?.message
                || (isEdit ? '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.' : '평가를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        }
        enterReview(isEdit ? dialog.review.id : created?.id)
        refreshAll()
        const withText = hasReviewText({ headline, comment })
        pendingToastRef.current = isEdit
            ? { message: reviewSavedMessage({ edited: true, listened: Boolean(listen), withText }) }
            : {
                message: reviewSavedMessage({ listened: Boolean(listen), withText, removed: created?.removedFromListenLater }),
                action: withText && created?.id ? { label: '리뷰 보기', to: `/reviews/${created.id}` } : undefined,
            }
        return ''
    }

    // 히어로 별 클릭 즉시 평점 저장 후 토스트에서 리뷰 작성·수정 창으로 연결
    const handleQuickRate = async (rating) => {
        if (!user) {
            requireRateLogin(rating)
            return false
        }
        if (quickRatingBusy) return false
        setQuickRatingBusy(true)
        setQuickRatingError('')
        try {
            let saved
            if (myReview) {
                saved = (await api.put(`/api/reviews/${myReview.id}`, {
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
                    logLabel: 'Album quick rating undo failed',
                })
                const hasText = hasReviewText(myReview)
                toast(`${formatRating(rating)}점으로 수정했습니다.`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: hasText ? '리뷰 수정' : '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: !hasText }),
                    },
                })
            } else {
                saved = (await api.post(`/api/albums/${itunesCollectionId}/reviews`, {
                    rating,
                    headline: '',
                    comment: '',
                })).data
                const undo = () => undoQuickRating({
                    request: () => deleteQuickRating(saved, 'ALBUM', itunesCollectionId),
                    successMessage: '별점 기록을 되돌렸습니다.',
                    toast,
                    resync: refreshAll,
                    logLabel: 'Album quick rating undo failed',
                })
                toast(quickRatedMessage(rating, saved.removedFromListenLater), {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: true }),
                    },
                })
            }
            refreshAll()
            return true
        } catch (error) {
            logError('Album quick rating failed', error)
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
            logError('Album review delete failed', error)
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
            requireLogin(loginMessage.like('이 리뷰'))
            return
        }
        setActionError(null)
        const error = await toggleLike(`/api/reviews/${review.id}/like`, review)
        if (!error) return
        logError('Review like failed', error)
        setActionError({ key: review.id, message: LIKE_FAILED })
    }

    // 누르면 메뉴가 닫히므로 결과는 토스트로
    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            toast('링크를 복사했습니다.')
        } catch (error) {
            logError('Copy failed', error)
            toast('링크를 복사하지 못했습니다. 주소창의 링크를 직접 복사해 주세요.', { tone: 'error' })
        }
    }

    const backButton = <BackButton onClick={goBack} label={direct ? '음악' : '뒤로'} />

    if (album.state === 'loading' && !data) {
        return <DetailSkeleton label="앨범 정보" top={backButton} />
    }

    if (album.state === 'error' && !data) {
        // 없는 앨범(404)·잘못된 번호(400)는 주소 안내만, 그 밖의 실패는 다시 시도만
        const notFound = album.errorStatus === 404 || album.errorStatus === 400
        return (
            <PageShell>
                {notFound ? (
                    <EmptyState className="mt-8" titleAs="h1" title="앨범을 찾을 수 없습니다" description="주소를 확인하거나 앨범을 다시 검색해 주세요." actionLabel="음악 찾기" actionTo="/songs" />
                ) : (
                    <EmptyState className="mt-8" titleAs="h1" role="alert" title="앨범 정보를 불러오지 못했습니다" description="잠시 후 다시 시도해 주세요." actionLabel="다시 시도" onAction={album.retry} />
                )}
            </PageShell>
        )
    }

    const writeLabel = !user ? '로그인하고 평가하기' : myReview ? '내 평가 수정' : '평가하기'
    const unavailable = Boolean(data.catalogStatus) && data.catalogStatus !== 'ACTIVE'
    const cover = coverAt(data.imageUrl, 300)
    // 머리 커버는 340px라 고해상도 화면에서 흐리지 않도록 600px
    const headCover = coverAt(data.imageUrl, 600)
    // 내 평가를 확인하기 전에는 바로 별점·평가하기를 잠가 기존 평가를 모른 채 새로 만들지 않게 함
    const statusPending = Boolean(user) && !status.data && status.state === 'loading'
    const artistPath = `/artists/${encodeURIComponent(data.artist)}${data.itunesArtistId ? `?id=${data.itunesArtistId}` : ''}`
    const tracks = data.tracks || []
    // 한 곡짜리 앨범은 수록곡 목록을 따로 두지 않고 정보의 수록곡 줄에서 그 곡으로 연결
    const showTracklist = tracks.length > 1
    const albumQueue = unavailable ? [] : toPreviewQueue(tracks, { cover: data.imageUrl })
    const albumLoaded = albumQueue.some((item) => player.isCurrent(item.id))
    const albumPlaying = albumLoaded && player.playing
    const toggleAlbumPreview = () => {
        if (albumQueue.length === 0) return
        if (albumLoaded) player.toggle()
        else player.play(albumQueue, 0)
    }
    const totalMinutes = Math.round(tracks.reduce((sum, track) => sum + (track.durationMs || 0), 0) / 60000)
    const totalLength = totalMinutes > 0 ? `${totalMinutes}분` : null
    // 형태 표시를 뗀 이름을 제목으로, 형태는 메타 줄 앞에. 형태를 모르는 예전 응답은 이름 끝으로 구분
    const releaseName = splitReleaseName(data.title)
    const releaseKind = recordTypeLabel(data.recordType) ?? releaseName.kind
    const year = releaseYear(data.releaseDate) ?? data.releaseYear
    const metaParts = [releaseKind, year, data.trackCount ? `${data.trackCount}곡` : null, totalLength, genreLabel(data.genre)].filter(Boolean)

    const openListDialog = () => {
        if (!user) {
            requireLogin(loginMessage.addToList('이 앨범'))
            return
        }
        setListDialogOpen(true)
    }

    const openListenDialog = () => {
        if (!user) {
            requireLogin(loginMessage.listen())
            return
        }
        setListenDialogOpen(true)
    }

    const listenCount = user ? status.data?.listenCount ?? 0 : 0

    const handleToggleListenLater = () => {
        if (!user) {
            requireLogin(loginMessage.listenLater('이 앨범'))
            return
        }
        toggleListenLater()
    }

    // 머리의 '동작 더 보기'에 들어가는 항목. 리스트에 담기·나중에 듣기는 머리의 둥근 단추
    const moreItems = [
        {
            key: 'listen',
            label: listenCount > 0 ? `들은 날 기록 · ${listenCount}회` : '들은 날 기록',
            leading: <Headphones className="h-4 w-4" aria-hidden="true" />,
            onClick: openListenDialog,
        },
        {
            key: 'copy',
            label: '링크 복사',
            leading: <Link2 className="h-4 w-4" aria-hidden="true" />,
            onClick: copyLink,
        },
    ]

    const reviewError = (retry, message = '리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', className = '') => (
        <div className={`flex items-center gap-2 ${className}`}>
            <ErrorNotice>{message}</ErrorNotice>
            <Button variant="ghost" size="sm" onClick={retry}>다시 시도</Button>
        </div>
    )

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

    const emptyReviews = (
        <EmptyState
            title="아직 리뷰가 없습니다"
            description={myReview && !hasReviewText(myReview) ? '남긴 별점에 감상을 더하면 첫 리뷰가 됩니다.' : '이 앨범을 들었다면 첫 리뷰를 남겨 주세요.'}
            actionLabel={user ? '리뷰 쓰기' : '로그인하고 평가하기'}
            onAction={openReviewDialog}
        />
    )

    const hasLoadedReviews = list.items.length > 0
    const otherReviews = myReview ? list.items.filter((review) => review.id !== myReview.id) : list.items
    // 목록은 서버가 글 유무와 별점으로 거르고, 따로 받은 내 리뷰만 여기서 같은 기준으로 확인
    const showMyReview = hasReviewText(myReview) && (ratingFilter == null || roundToHalf(Number(myReview.rating)) === ratingFilter)
    const noWrittenReviews = !list.loading && !list.error && otherReviews.length === 0 && !showMyReview
    const reviewsHeader = reviewsHeading({
        name: releaseName.title,
        writtenCount: summaryReviewCount,
        ratingFilter,
        shownCount: (showMyReview ? 1 : 0) + otherReviews.length,
        complete: list.last && !list.loading && !list.error,
    })
    const myRatingProps = {
        myRating: myReview ? Number(myReview.rating) : 0,
        onQuickRate: handleQuickRate,
        ratingBusy: quickRatingBusy,
        // 별점만 남긴 평가는 카드가 없어 삭제 실패를 '내 별점'에서 알림
        ratingError: quickRatingError
            || (myReview && !hasReviewText(myReview) && actionError?.key === myReview.id ? actionError.message : ''),
        // 저장 뒤 내 평가를 다시 받는 동안에도 잠금. 새 평가 번호를 모른 채 한 번 더 만들지 않게 함
        locked: Boolean(user) && status.state === 'loading',
        onDelete: myReview ? () => handleDelete(myReview.id) : undefined,
        deleting: Boolean(myReview && busyId === myReview.id),
        withText: hasReviewText(myReview),
        signedIn: Boolean(user),
    }

    return (
        <div className="pb-8 md:pb-16">
            <DetailCoverHead
                cover={headCover}
                label="앨범 정보"
                top={backButton}
                art={<CoverArt src={headCover} alt={`${releaseName.title} 커버`} priority shadow="mb-cover-lift-head" className="w-full" />}
                actions={(
                    <>
                        <HeadActionRow
                            dig={data.itunesArtistId ? { label: '이 앨범에서 디깅', artistId: data.itunesArtistId } : null}
                            onMore={setMenuAnchor}
                            moreOpen={Boolean(menuAnchor)}
                            tools={(
                                <>
                                    <RoundButton tone="cover" label="리스트에 담기" caption="리스트" onClick={openListDialog}>
                                        <ListPlus aria-hidden="true" />
                                    </RoundButton>
                                    <RoundButton
                                        tone="cover"
                                        label={listenLater ? '나중에 듣기 해제' : '나중에 듣기'}
                                        caption="나중에"
                                        active={listenLater}
                                        disabled={statusPending}
                                        onClick={handleToggleListenLater}
                                    >
                                        <Clock aria-hidden="true" />
                                    </RoundButton>
                                </>
                            )}
                        >
                            <Button
                                variant="cover"
                                size="lg"
                                className={HEAD_PILL}
                                // 내 평가를 확인하기 전에는 기존 평가를 모른 채 새로 만들 수 있어 잠금
                                disabled={statusPending || Boolean(myReview && busyId === myReview.id)}
                                onClick={openReviewDialog}
                            >
                                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                                {writeLabel}
                            </Button>
                            {albumQueue.length > 0 && (
                                <Button
                                    variant="coverLine"
                                    size="lg"
                                    className={HEAD_PILL}
                                    onClick={toggleAlbumPreview}
                                    aria-label={albumPlaying ? `${releaseName.title} 미리듣기 일시정지` : `${releaseName.title} 미리듣기`}
                                >
                                    {albumPlaying
                                        ? <NowPlayingBars />
                                        : <Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                                    {albumPlaying ? '일시정지' : '미리듣기'}
                                </Button>
                            )}
                        </HeadActionRow>
                        <HeadActionError>{actionError?.key === 'panel' ? actionError.message : ''}</HeadActionError>
                    </>
                )}
            >
                <h1 className={HEAD_TITLE}>
                    {releaseName.title}
                </h1>
                <Link
                    to={artistPath}
                    className={HEAD_ARTIST}
                >
                    {data.artist}
                    <ChevronRight className="mb-more-arrow h-5 w-5" aria-hidden="true" />
                </Link>
                {metaParts.length > 0 && <p className={HEAD_META}><MetaParts parts={metaParts} /></p>}
                <p className={HEAD_SCORE}>
                    {summary && (
                        <>
                            {summary.reviewCount > 0 && <HeadAverage value={summary.averageRating} />}
                            {/* 별점만 남긴 평가도 세는 수라 '평가' */}
                            <span className="text-sm text-mb-text-2">
                                {summary.reviewCount > 0 ? `평가 ${summary.reviewCount}개` : '아직 평가가 없습니다'}
                            </span>
                        </>
                    )}
                </p>
            </DetailCoverHead>

            <div className="mx-auto max-w-[1200px] px-5 md:px-10">
                <div ref={bodyStartRef} aria-hidden="true" />
                {unavailable && (
                    <p role="status" className="mb-tile mt-8 px-5 py-4 text-sm text-mb-text-2">
                        이 앨범은 현재 Apple Music에서 제공되지 않아 커버와 스토어 링크를 보여 주지 않습니다. 남겨 둔 리뷰는 그대로 볼 수 있습니다.
                    </p>
                )}
                {tab === 'home' ? (
                    <div key="home" className="mb-tab-panel">
                        <section className="mt-8 md:mt-10">
                            <SectionHeader title="평가 및 리뷰" />
                            <RatingSummary
                                summary={summary}
                                failed={ratings.state === 'error'}
                                onRetry={ratings.retry}
                                onSelectRating={openReviews}
                                onOpenReviews={(opener) => openReviews(null, opener)}
                                {...myRatingProps}
                                subject="앨범"
                                onWrite={openReviewDialog}
                                writeLabel={user ? '리뷰 쓰기' : '로그인하고 리뷰 쓰기'}
                            >
                                <AvatarStack
                                    followedUrl={`/api/albums/${itunesCollectionId}/raters/followed`}
                                    total={summary?.reviewCount}
                                    shownIds={popular.loading && popularReviews.length === 0 ? null : popularReviews.map((review) => review.userId)}
                                    className="mt-3"
                                />
                            </RatingSummary>
                            {/* 평가가 하나도 없으면 위 통합 타일이 리뷰 빈 상태까지 맡음 */}
                            {summary?.reviewCount > 0 && (
                                <div className="mt-10">
                                    {(popular.loading || popular.error || popularReviews.length > 0) && (
                                        <SectionHeader sub title="인기 리뷰" onMore={() => openReviews()} />
                                    )}
                                    {popular.loading && popular.items.length === 0 && <Skeleton height={160} borderRadius={18} />}
                                    {popular.error && reviewError(popular.reload)}
                                    {!popular.loading && !popular.error && popularReviews.length === 0 && (
                                        <ReviewPrompt
                                            title="아직 글로 남긴 리뷰가 없습니다."
                                            description="이 앨범의 첫 리뷰를 남겨 주세요."
                                            actionLabel={user ? '리뷰 쓰기' : '로그인하고 리뷰 쓰기'}
                                            onAction={openReviewDialog}
                                        />
                                    )}
                                    {popularReviews.length > 0 && !popular.error && (
                                        // 좁은 폭은 가로로 넘기는 줄(다음 타일이 살짝 보이게), 세 칸이 되는 lg부터 격자. 둘뿐이면 태블릿에서 폭을 나눠 채움
                                        <div className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 mb-scrollbar-none md:-mx-10 md:scroll-px-10 md:gap-4 md:px-10 lg:mx-0 lg:grid lg:scroll-px-0 lg:grid-cols-3 lg:overflow-visible lg:px-0">
                                            {popularReviews.map((review) => (
                                                <div key={review.id} className="flex w-[84%] shrink-0 snap-start md:w-[46%] md:grow lg:w-auto [&>article]:min-w-0 [&>article]:flex-1">
                                                    <ReviewCard {...reviewProps(review)} />
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </section>

                        {/* 수록곡이 있으면 수록곡 | 정보 340px, 없으면 정보가 전체 폭에서 두 열 */}
                        <div className={`mt-12 grid grid-cols-1 gap-10 md:mt-14 ${showTracklist ? 'lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12' : ''}`}>
                            {showTracklist && (
                                <AlbumTracklist key={itunesCollectionId} tracks={tracks} cover={data.imageUrl} collapsible className="min-w-0" />
                            )}
                            <section aria-labelledby="album-info-heading">
                                <h2 id="album-info-heading" className="mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">정보</h2>
                                <InfoGrid
                                    single
                                    className={showTracklist ? '' : 'md:grid-cols-2 md:gap-x-12'}
                                    items={[
                                        data.releaseDate
                                            ? { label: '발매일', value: formatReleaseDate(data.releaseDate) }
                                            : { label: '발매 연도', value: data.releaseYear },
                                        { label: '발매 형태', value: releaseKind },
                                        { label: '장르', value: genreLabel(data.genre) },
                                        {
                                            label: '수록곡',
                                            value: tracks.length === 1
                                                ? <Link to={`/songs/${tracks[0].itunesTrackId}`} className="mb-hit rounded underline decoration-mb-border underline-offset-4 hover:decoration-current">{tracks[0].title}</Link>
                                                : data.trackCount ? `${data.trackCount}곡` : null,
                                        },
                                        { label: '총 재생 시간', value: totalLength },
                                        { label: '출처', value: 'iTunes' },
                                    ]}
                                />
                                <div className="mt-5 flex flex-col items-start gap-1">
                                    <ListenLinks appleMusicUrl={data.storeUrl} artist={data.artist} title={releaseName.title} />
                                    {/* 수록곡 목록이 있으면 출처는 그 아래에 있음 */}
                                    {!showTracklist && albumQueue.length > 0 && <PreviewCredit />}
                                </div>
                            </section>
                        </div>

                        <RelatedLists key={itunesCollectionId} url={`/api/albums/${itunesCollectionId}/lists?size=3`} heading="이 앨범이 담긴 리스트" className="mt-12 md:mt-14" />
                        <OtherAlbums artist={data.artist} albums={otherAlbums} className="mt-12 md:mt-14" />
                    </div>
                ) : (
                    // 리뷰가 적거나 불러오는 중이어도 본문 시작까지 스크롤할 수 있는 최소 높이
                    <div key="reviews" className="mb-tab-panel mt-8 grid min-h-[calc(100dvh-4rem)] grid-cols-1 gap-x-10 gap-y-6 md:mt-10 lg:grid-cols-[minmax(0,1fr)_320px]">
                        <div className="min-w-0">
                            <SectionHeader {...reviewsHeader} action={<CloseReviewsButton label="앨범 정보 보기" onClick={closeReviews} />} />
                            <RatingDistributionCard
                                className="mb-6 lg:hidden"
                                summary={summary}
                                failed={ratings.state === 'error'}
                                onRetry={ratings.retry}
                                selectedRating={ratingFilter}
                                onSelectRating={setRatingFilter}
                            >
                                {belowLg && <MyRating density="compact" {...myRatingProps} />}
                            </RatingDistributionCard>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <SegmentedControl label="리뷰 정렬" value={reviewSort} onChange={setReviewSort} items={SORT_ITEMS} />
                                <RatingFilterChip rating={ratingFilter} onClear={() => setRatingFilter(null)} />
                            </div>
                            {!noWrittenReviews && <RatingOnlyLine people={ratingOnly} waiting={list.loading && !hasLoadedReviews} />}

                            <div className="mt-5">
                                <ReviewRows
                                    listRef={reviewRowsRef}
                                    myReview={showMyReview ? myReview : null}
                                    reviews={otherReviews}
                                    reviewProps={reviewProps}
                                    loading={list.loading && !hasLoadedReviews}
                                />
                                {list.error && !hasLoadedReviews && reviewError(list.reload, undefined, showMyReview ? 'mt-4' : '')}
                                {noWrittenReviews && (
                                    <>
                                        {ratingFilter == null && emptyReviews}
                                        <RatingOnlyList
                                            people={ratingOnly}
                                            className={ratingFilter == null ? 'mt-10' : ''}
                                            empty={ratingFilter != null && (
                                                <EmptyState
                                                    title={`${formatRating(ratingFilter)}점 리뷰가 없습니다`}
                                                    description="필터를 해제하면 모든 별점의 리뷰를 볼 수 있습니다."
                                                    actionLabel="전체 리뷰 보기"
                                                    onAction={() => setRatingFilter(null)}
                                                />
                                            )}
                                        />
                                    </>
                                )}
                            </div>
                            {/* 이어 받기 실패는 받은 리뷰를 그대로 두고 더 보기 자리에서 알림 */}
                            {list.error && hasLoadedReviews && reviewError(list.loadMore, '리뷰를 더 불러오지 못했습니다.', 'mt-4 justify-center')}
                            {!list.last && !list.error && (
                                <div className="mt-6 flex justify-center">
                                    <Button variant="secondary" loading={list.loading} onClick={list.loadMore}>더 보기</Button>
                                </div>
                            )}
                        </div>

                        {/* 데스크톱 리뷰 탭 옆 칸: 별점 분포 필터와 내 평점 */}
                        <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block lg:self-start">
                            <Card>
                                <h2 className="mb-3 text-lead font-semibold">별점 분포</h2>
                                {summary ? (
                                    <RatingHistogram
                                        distribution={summary.distribution}
                                        selectedRating={ratingFilter}
                                        onSelectRating={setRatingFilter}
                                    />
                                ) : ratings.state === 'error' ? (
                                    <ErrorNotice>별점 분포를 불러오지 못했습니다.</ErrorNotice>
                                ) : (
                                    <Skeleton height={124} />
                                )}
                            </Card>
                            {!belowLg && (
                                <Card>
                                    <MyRating {...myRatingProps} />
                                </Card>
                            )}
                        </aside>
                    </div>
                )}
            </div>

            {menuAnchor && (
                <ActionSheet
                    anchor={menuAnchor}
                    title={releaseName.title}
                    sub={data.artist}
                    cover={cover}
                    items={moreItems}
                    footer={(
                        <>
                            <ListenLinks appleMusicUrl={data.storeUrl} artist={data.artist} title={releaseName.title} />
                            {actionError?.key === 'panel' && <ErrorNotice>{actionError.message}</ErrorNotice>}
                        </>
                    )}
                    onClose={() => setMenuAnchor(null)}
                />
            )}

            {listDialogOpen && (
                <AddToListDialog
                    type="ALBUM"
                    itunesId={Number(itunesCollectionId)}
                    target={{ title: releaseName.title, sub: data.artist, cover: data.imageUrl }}
                    onClose={() => setListDialogOpen(false)}
                />
            )}

            {listenDialogOpen && (
                <ListenDialog
                    type="ALBUM"
                    itunesId={Number(itunesCollectionId)}
                    targetTitle={data.title}
                    onSaved={(result) => {
                        pendingToastRef.current = listenSavedToast(result)
                        status.retry()
                    }}
                    onClose={() => {
                        setListenDialogOpen(false)
                        showPendingToast()
                    }}
                />
            )}

            {dialog && (
                <ReviewDialog
                    key={`${dialog.mode}-${dialog.review?.id ?? 'new'}-${dialog.allowListen ? 'listen' : 'plain'}`}
                    title={dialog.mode === 'edit' && !dialog.allowListen ? '평가 수정' : '평가 남기기'}
                    target={{
                        cover,
                        title: releaseName.title,
                        sub: [data.artist, releaseKind || '앨범', year].filter(Boolean).join(' · '),
                    }}
                    placeholder="이 앨범에 대한 생각을 남겨 주세요."
                    initialRating={dialog.rating || Number(dialog.review?.rating) || 0}
                    initialHeadline={dialog.review?.headline || ''}
                    initialComment={dialog.review?.comment || ''}
                    submitLabel={dialog.mode === 'edit' && !dialog.allowListen ? '저장' : '평가 등록'}
                    withListen={dialog.mode !== 'edit' || dialog.allowListen}
                    onSubmit={submitReview}
                    onClose={() => {
                        setDialog(null)
                        showPendingToast()
                    }}
                />
            )}
        </div>
    )
}
