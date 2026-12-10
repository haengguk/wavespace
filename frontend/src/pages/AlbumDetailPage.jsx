import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, ChevronRight, Clock, Headphones, Link2, MoreHorizontal, Star, X } from 'lucide-react'
import api from '../api/axios'
import { addListenLater, createListen, listenSavedToast, removeListenLater } from '../api/listens'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { toPreviewQueue, usePlayer } from '../context/playerState'
import { useApiData } from '../hooks/useApiData'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'
import {
    ActionList,
    ActionSheet,
    AppleMusicLink,
    BackButton,
    Button,
    Card,
    CoverArt,
    EmptyState,
    ErrorNotice,
    IconSwap,
    InfoGrid,
    PlayButton,
    RatingHistogram,
    ReviewCard,
    ReviewDialog,
    SectionHeader,
    SegmentedControl,
    Skeleton,
    SwapText,
    Tabs,
    tabPanelProps,
} from '../components/ui'
import AlbumTracklist from '../components/song/AlbumTracklist'
import DetailHero from '../components/song/DetailHero'
import RatingPanel from '../components/song/RatingPanel'
import AddToListDialog from '../components/lists/AddToListDialog'
import ListenDialog from '../components/listens/ListenDialog'
import RelatedLists from '../components/lists/RelatedLists'
import { logError } from '../utils/logError'
import { undoQuickRating } from '../utils/quickRatingUndo'
import { formatRating, roundToHalf } from '../utils/rating'
import { formatReleaseDate, recordTypeLabel, releaseYear, splitReleaseName } from '../utils/release'
import ReviewPrompt from '../components/song/ReviewPrompt'
import { hasReviewText } from '../utils/reviewText'

const SORT_ITEMS = [
    { key: 'createdAt', label: '최신순' },
    { key: 'likeCount', label: '인기순' },
]
const POPULAR_COUNT = 3
// 홈의 인기 리뷰는 글이 있는 리뷰만. 별점만 남긴 평가를 거르고도 3개를 채우도록 좋아요순으로 넉넉히 받음
const POPULAR_POOL = 20
const REVIEW_PAGE_SIZE = 10
const OTHER_ALBUM_COUNT = 8

function PageShell({ children }) {
    return <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-2 md:px-6 md:pb-16 md:pt-6">{children}</div>
}

// 같은 아티스트의 다른 앨범. 불러오지 못하면 조용히 뺌
function OtherAlbums({ artist, albums, className = '' }) {
    if (albums.length === 0) return null

    return (
        <section className={className}>
            <h2 className="mb-3 text-lg font-semibold">{artist}의 다른 앨범</h2>
            <Card padded={false} className="divide-y divide-mb-border overflow-hidden">
                {albums.map((album) => {
                    const { title, kind } = splitReleaseName(album.collectionName)
                    const year = album.releaseDate ? new Date(album.releaseDate).getFullYear() : null
                    return (
                        <Link
                            key={album.collectionId}
                            to={`/albums/${album.collectionId}`}
                            className="flex items-center gap-3 px-3 py-2.5 hover:bg-mb-surface-2"
                        >
                            <CoverArt src={album.artworkUrl100} size={48} />
                            <span className="min-w-0">
                                <span className="block truncate font-semibold text-mb-text">{title}</span>
                                <span className="block text-sm text-mb-text-2">{[kind, year].filter(Boolean).join(' · ')}</span>
                            </span>
                        </Link>
                    )
                })}
            </Card>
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
    const [ratingFilter, setRatingFilter] = useState(null)
    const popular = usePagedList(`/api/albums/${itunesCollectionId}/reviews?sort=likeCount`, POPULAR_POOL)
    const popularReviews = popular.items.filter(hasReviewText).slice(0, POPULAR_COUNT)
    // 별점 필터는 서버가 거르므로 주소에 넣어, 바뀌면 진행 중 요청을 버리고 그 별점의 첫 페이지부터 다시 받음
    const ratingQuery = ratingFilter == null ? '' : `&rating=${ratingFilter}`
    const list = usePagedList(tab === 'reviews' ? `/api/albums/${itunesCollectionId}/reviews?sort=${reviewSort}${ratingQuery}` : null, REVIEW_PAGE_SIZE)

    const [dialog, setDialog] = useState(null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    const [listenDialogOpen, setListenDialogOpen] = useState(false)
    const [actionSheetOpen, setActionSheetOpen] = useState(false)
    const [copied, setCopied] = useState(false)
    const [busyId, setBusyId] = useState(null)
    const [listenLaterBusy, setListenLaterBusy] = useState(false)
    const [actionError, setActionError] = useState(null)
    // 대화상자가 닫힌 뒤 띄울 토스트: { message, action? }
    const pendingToastRef = useRef(null)
    const [quickRatingBusy, setQuickRatingBusy] = useState(false)
    const [quickRatingError, setQuickRatingError] = useState('')
    const copiedTimerRef = useRef(null)
    useEffect(() => () => window.clearTimeout(copiedTimerRef.current), [])

    const data = album.data
    useDocumentTitle(data ? `${data.title} · ${data.artist}` : '앨범')
    // 데스크톱 사이드바와 모바일 하단 두 곳에 그리므로 한 번만 조회
    // 이름만으로 찾으면 제목만 같은 남의 앨범이 섞이므로 아는 경우 아티스트 ID를 함께 보냄
    const artistAlbums = useApiData(data?.artist
        ? `/api/artists/${encodeURIComponent(data.artist)}/albums${data.itunesArtistId ? `?artistId=${data.itunesArtistId}` : ''}`
        : null)
    const otherAlbums = (Array.isArray(artistAlbums.data) ? artistAlbums.data : [])
        .filter((item) => item.collectionId && String(item.collectionId) !== String(itunesCollectionId))
        .slice(0, OTHER_ALBUM_COUNT)

    const myReview = user ? status.data?.myReview ?? null : null
    const summary = ratings.data
    const summaryReviewCount = summary?.reviewCount ?? null
    const tabItems = useMemo(() => [
        { key: 'home', label: '홈' },
        { key: 'reviews', label: summaryReviewCount != null ? `리뷰 ${summaryReviewCount}` : '리뷰' },
    ], [summaryReviewCount])

    // 로그인 후 이 앨범으로 돌아오도록 현재 위치를 넘김
    const requireLogin = () => navigate('/login', { state: { from: location } })

    const changeTab = (key) => {
        if (key !== 'reviews') setRatingFilter(null)
        setSearchParams(key === 'reviews' ? { tab: 'reviews' } : {}, { replace: true })
    }

    const goBack = () => {
        // 외부에서 바로 들어온 경우 되돌아갈 기록이 없으므로 음악 찾기로 이동
        if (location.key === 'default') {
            navigate('/songs')
        } else {
            navigate(-1)
        }
    }

    const refreshAll = () => {
        ratings.retry()
        status.retry()
        popular.reload()
        list.reload()
    }

    const openReviewDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        setDialog(myReview
            ? { mode: 'edit', review: myReview, allowListen: !myReview.comment?.trim() && listenCount === 0 }
            : { mode: 'create' })
    }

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
                        relisten: listen.relisten,
                    })
                }
            } else {
                const listenFields = listen ? { listenedOn: listen.listenedOn, relisten: listen.relisten } : {}
                created = (await api.post(`/api/albums/${itunesCollectionId}/reviews`, { rating, headline, comment, ...listenFields })).data
            }
        } catch (error) {
            logError('Album review submit failed', error)
            return error.response?.data?.message
                || (isEdit ? '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.' : '평가를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        }
        refreshAll()
        pendingToastRef.current = isEdit
            ? { message: listen ? '평가를 저장하고 들은 기록에 남겼습니다.' : '평가를 수정했습니다.' }
            : {
                message: listen ? '평가를 등록하고 들은 기록에 남겼습니다.' : '평가를 등록했습니다.',
                action: created?.id ? { label: '리뷰 보기', to: `/reviews/${created.id}` } : undefined,
            }
        return ''
    }

    // 히어로 별 클릭 즉시 평점 저장 후 토스트에서 리뷰 작성·수정 창으로 연결
    const handleQuickRate = async (rating) => {
        if (!user) {
            requireLogin()
            return
        }
        if (quickRatingBusy) return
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
                const hasText = Boolean(myReview.comment?.trim())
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
                    request: () => api.delete(`/api/reviews/${saved.id}`),
                    successMessage: '별점 기록을 되돌렸습니다.',
                    toast,
                    resync: refreshAll,
                    logLabel: 'Album quick rating undo failed',
                })
                toast(`${formatRating(rating)}점으로 기록했습니다.`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: true }),
                    },
                })
            }
            refreshAll()
        } catch (error) {
            logError('Album quick rating failed', error)
            setQuickRatingError(error.response?.data?.message || '별점을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setQuickRatingBusy(false)
        }
    }

    const handleDelete = async (reviewId) => {
        setBusyId(reviewId)
        setActionError(null)
        try {
            await api.delete(`/api/reviews/${reviewId}`)
            toast('리뷰를 삭제했습니다.')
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

    const handleToggleLike = async (reviewId) => {
        if (!user) {
            requireLogin()
            return
        }
        setActionError(null)
        try {
            await api.post(`/api/reviews/${reviewId}/like`)
            popular.reload()
            list.reload()
        } catch (error) {
            logError('Review like failed', error)
            setActionError({ key: reviewId, message: '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
        }
    }

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href)
            setCopied(true)
            window.clearTimeout(copiedTimerRef.current)
            copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000)
        } catch (error) {
            logError('Copy failed', error)
            setActionError({ key: 'panel', message: '링크를 복사하지 못했습니다.' })
        }
    }

    if (album.state === 'loading' && !data) {
        return (
            <PageShell>
                <div className="flex gap-5" aria-busy="true">
                    <Skeleton width={200} height={200} />
                    <div className="flex-1">
                        <Skeleton height={40} width="60%" />
                        <Skeleton height={20} width="30%" className="mt-2" />
                    </div>
                </div>
            </PageShell>
        )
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
    const cover = data.imageUrl?.replace('100x100', '300x300')
    const artistPath = `/artists/${encodeURIComponent(data.artist)}${data.itunesArtistId ? `?id=${data.itunesArtistId}` : ''}`
    const tracks = data.tracks || []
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
    // 발매 형태·연도는 히어로 위 줄에 따로 표시. 형태를 모르는 예전 응답은 이름 끝으로 구분
    const releaseName = splitReleaseName(data.title)
    const releaseKind = recordTypeLabel(data.recordType) ?? releaseName.kind
    const year = releaseYear(data.releaseDate) ?? data.releaseYear
    const subline = [data.trackCount ? `${data.trackCount}곡` : null, totalLength, data.genre].filter(Boolean).join(' · ')

    const openListDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        setListDialogOpen(true)
    }

    const openListenDialog = () => {
        if (!user) {
            requireLogin()
            return
        }
        setListenDialogOpen(true)
    }

    const listenLater = Boolean(user) && Boolean(status.data?.listenLater)
    const listenCount = user ? status.data?.listenCount ?? 0 : 0

    const handleToggleListenLater = async () => {
        if (!user) {
            requireLogin()
            return
        }
        if (listenLaterBusy) return
        const next = !listenLater
        setListenLaterBusy(true)
        setActionError(null)
        try {
            if (next) {
                await addListenLater('ALBUM', itunesCollectionId)
            } else {
                await removeListenLater('ALBUM', itunesCollectionId)
            }
            status.retry()
            if (next) {
                toast('나중에 듣기에 담았습니다.', { action: { label: '나중에 듣기 보기', to: '/profile', state: { tab: 'listenLater' } } })
            } else {
                toast('나중에 듣기에서 뺐습니다.')
            }
        } catch (error) {
            logError('Album listen later failed', error)
            setActionError({ key: 'panel', message: error.response?.data?.message || '나중에 듣기에 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.' })
        } finally {
            setListenLaterBusy(false)
        }
    }

    const actionItems = [
        {
            key: 'listen',
            label: listenCount > 0 ? `들은 날 기록 · ${listenCount}회` : '들은 날 기록',
            leading: <Headphones className="h-4 w-4" aria-hidden="true" />,
            onClick: openListenDialog,
        },
        {
            key: 'listenLater',
            label: listenLater ? '나중에 듣기 해제' : '나중에 듣기',
            leading: <Clock className="h-4 w-4" aria-hidden="true" />,
            onClick: handleToggleListenLater,
            active: listenLater,
            keepOpen: true,
        },
        { key: 'addToList', label: '리스트에 담기', onClick: openListDialog },
        {
            key: 'copy',
            label: <SwapText>{copied ? '복사됨' : '링크 복사'}</SwapText>,
            leading: <IconSwap from={Link2} to={Check} done={copied} />,
            onClick: copyLink,
        },
    ]

    const reviewError = (retry) => (
        <div className="flex items-center gap-2">
            <ErrorNotice>리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</ErrorNotice>
            <Button variant="ghost" size="sm" onClick={retry}>다시 시도</Button>
        </div>
    )

    const renderReview = (review, id) => (
        <ReviewCard
            key={review.id}
            id={id}
            review={review}
            isOwner={Boolean(user) && user.username === review.username}
            reportable
            busy={busyId === review.id}
            error={actionError?.key === review.id ? actionError.message : ''}
            onToggleLike={() => handleToggleLike(review.id)}
            onEdit={() => setDialog({ mode: 'edit', review })}
            onDelete={() => handleDelete(review.id)}
        />
    )

    const emptyReviews = (
        <EmptyState
            title="아직 리뷰가 없습니다"
            description="첫 평가를 남겨 보세요."
            actionLabel={writeLabel}
            onAction={openReviewDialog}
        />
    )

    const otherReviews = myReview ? list.items.filter((review) => review.id !== myReview.id) : list.items
    // 목록은 서버가 별점으로 거르고, 따로 받은 내 리뷰만 여기서 같은 기준으로 확인
    const showMyReview = Boolean(myReview) && (ratingFilter == null || roundToHalf(Number(myReview.rating)) === ratingFilter)

    return (
        <PageShell>
            <div className="mb-2 flex items-center justify-between gap-2 md:mb-4">
                <BackButton onClick={goBack} />
                <button
                    type="button"
                    onClick={() => setActionSheetOpen(true)}
                    aria-haspopup="dialog"
                    aria-label="들은 날·나중에 듣기 등 더 보기"
                    className="mb-press flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text lg:hidden"
                >
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                </button>
            </div>

            <DetailHero
                backdrop={cover}
                cover={(
                    <CoverArt
                        src={cover}
                        alt={`${data.title} 커버`}
                        priority
                        className="h-[148px] w-[148px] rounded-lg sm:h-[220px] sm:w-[220px]"
                    />
                )}
                info={(
                    <>
                        <p className="text-sm font-semibold text-mb-text-2">{[releaseKind, year].filter(Boolean).join(' · ')}</p>
                        <h1 className="mt-0.5 text-headline-sm font-bold leading-tight text-mb-text sm:mt-1 sm:text-display-lg">{releaseName.title}</h1>
                        <Link to={artistPath} className="mb-more mt-1.5 inline-flex items-center gap-1 rounded text-lead font-semibold text-mb-text transition-colors hover:text-mb-accent-text hover:underline sm:mt-2.5">
                            {data.artist}
                            <ChevronRight className="mb-more-arrow h-4 w-4 text-mb-text-2" aria-hidden="true" />
                        </Link>
                        {subline && <p className="mt-1 text-sm text-mb-text-2 sm:mt-2 sm:text-body">{subline}</p>}
                        {albumQueue.length > 0 && (
                            <div className="mt-3 flex justify-center sm:justify-start">
                                <PlayButton
                                    variant="pill"
                                    label={albumPlaying ? '일시정지' : '미리듣기'}
                                    playing={albumPlaying}
                                    loaded={albumLoaded}
                                    onClick={toggleAlbumPreview}
                                    aria-label={albumPlaying ? `${releaseName.title} 미리듣기 일시정지` : `${releaseName.title} 미리듣기`}
                                />
                            </div>
                        )}
                    </>
                )}
                panel={(
                    <RatingPanel
                        summary={summary}
                        failed={ratings.state === 'error'}
                        onRetry={ratings.retry}
                        myRating={myReview ? Number(myReview.rating) : 0}
                        writeLabel={writeLabel}
                        onWrite={openReviewDialog}
                        onShowReviews={() => changeTab('reviews')}
                        onDelete={myReview ? () => handleDelete(myReview.id) : undefined}
                        deleting={Boolean(myReview && busyId === myReview.id)}
                        onQuickRate={handleQuickRate}
                        ratingBusy={quickRatingBusy}
                        ratingError={quickRatingError}
                    />
                )}
            />

            {unavailable && (
                <p role="status" className="mt-4 mb-tile px-4 py-3 text-sm text-mb-text-2 md:mt-6">
                    이 앨범은 현재 Apple Music에서 제공되지 않아 커버와 스토어 링크를 보여 주지 않습니다. 남겨 둔 리뷰는 그대로 볼 수 있습니다.
                </p>
            )}

            <Tabs
                variant="segment"
                size="lg"
                fill="mobile"
                className="mt-5 md:mt-8"
                label="앨범 상세 탭"
                idBase="album-detail"
                value={tab}
                onChange={changeTab}
                items={tabItems}
            />

            {tab === 'home' ? (
                // 모바일은 수록곡 → 인기 리뷰 → 리스트 → 동작·정보 순(Musicboard 모바일 구조), 데스크톱(lg+)은 2열 유지
                <div key="home" {...tabPanelProps('album-detail', tab)} className="mb-tab-panel mt-5 grid grid-cols-1 gap-x-4 gap-y-5 md:mt-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:gap-y-8">
                    {tracks.length > 0 && (
                        <AlbumTracklist key={itunesCollectionId} tracks={tracks} cover={data.imageUrl} collapsible className="min-w-0 lg:col-start-1 lg:row-start-1" />
                    )}

                    <div className={`min-w-0 lg:col-start-1 ${tracks.length > 0 ? 'lg:row-start-2' : 'lg:row-start-1'}`}>
                        <section>
                            <SectionHeader title="인기 리뷰" onMore={() => changeTab('reviews')} />
                            {popular.loading && popular.items.length === 0 && <Skeleton height={140} borderRadius={8} />}
                            {popular.error && reviewError(popular.reload)}
                            {/* 평점 블록이 아직 머리에 있어 리뷰 빈 상태는 낮은 한 줄 타일 */}
                            {!popular.loading && !popular.error && popularReviews.length === 0 && (
                                <ReviewPrompt
                                    title={summary?.reviewCount > 0 ? '아직 글로 남긴 리뷰가 없습니다.' : '아직 평가와 리뷰가 없습니다.'}
                                    description="이 앨범의 첫 리뷰를 남겨 주세요."
                                    actionLabel={user ? '리뷰 쓰기' : '로그인하고 리뷰 쓰기'}
                                    onAction={openReviewDialog}
                                />
                            )}
                            {popularReviews.length > 0 && !popular.error && (
                                <div className="grid gap-3">{popularReviews.map((review) => renderReview(review))}</div>
                            )}
                            {summary && summary.reviewCount > POPULAR_COUNT && (
                                <div className="mt-4 flex justify-center">
                                    <Button variant="secondary" onClick={() => changeTab('reviews')}>리뷰 더 보기</Button>
                                </div>
                            )}
                        </section>

                        <RelatedLists key={itunesCollectionId} url={`/api/albums/${itunesCollectionId}/lists?size=3`} heading="이 앨범이 담긴 리스트" />
                        <OtherAlbums artist={data.artist} albums={otherAlbums} className="mt-8 lg:hidden" />
                    </div>

                    {/* 사이드바가 화면보다 길어 고정하지 않음 */}
                    <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
                        {/* 모바일은 상단 더 보기 시트가 같은 동작을 맡아 곡 상세처럼 숨김 */}
                        <div className="hidden lg:block">
                            <ActionList items={actionItems} />
                        </div>
                        <div className="mt-2 flex flex-col items-start">
                            <AppleMusicLink href={data.storeUrl} />
                        </div>
                        <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
                        {actionError?.key === 'panel' && <ErrorNotice className="mt-2">{actionError.message}</ErrorNotice>}
                        <section className="mt-6" aria-labelledby="album-info-heading">
                            <Card>
                                <h2 id="album-info-heading" className="mb-3 text-lg font-semibold">정보</h2>
                                {summary ? (
                                    <RatingHistogram
                                        distribution={summary.distribution}
                                        selectedRating={tab === 'reviews' ? ratingFilter : null}
                                        onSelectRating={(next) => {
                                            setRatingFilter(next)
                                            if (next != null) changeTab('reviews')
                                        }}
                                    />
                                ) : ratings.state === 'error' ? (
                                    <ErrorNotice>평점 분포를 불러오지 못했습니다.</ErrorNotice>
                                ) : (
                                    <Skeleton height={124} />
                                )}
                                <InfoGrid
                                    single
                                    className="mt-3 text-sm"
                                    items={[
                                        data.releaseDate
                                            ? { label: '발매일', value: formatReleaseDate(data.releaseDate) }
                                            : { label: '발매 연도', value: data.releaseYear },
                                        { label: '장르', value: data.genre },
                                        { label: '수록곡', value: data.trackCount ? `${data.trackCount}곡` : null },
                                        { label: '총 재생 시간', value: totalLength },
                                        { label: '출처', value: 'iTunes' },
                                    ]}
                                />
                            </Card>
                        </section>
                        {/* 모바일에서는 본문을 먼저 보이도록 페이지 맨 아래로 이동 */}
                        <OtherAlbums artist={data.artist} albums={otherAlbums} className="mt-6 hidden lg:block" />
                    </aside>
                </div>
            ) : (
                <div key="reviews" {...tabPanelProps('album-detail', tab)} className="mb-tab-panel mt-5 grid grid-cols-1 gap-x-6 gap-y-6 md:mt-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <SegmentedControl label="리뷰 정렬" value={reviewSort} onChange={setReviewSort} items={SORT_ITEMS} />
                            {ratingFilter != null && (
                                <button
                                    type="button"
                                    onClick={() => setRatingFilter(null)}
                                    aria-label={`${formatRating(ratingFilter)}점 필터 해제`}
                                    className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-mb-accent-soft px-3 text-sm font-semibold text-mb-accent-text before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:bg-mb-accent-soft/80"
                                >
                                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                                    {formatRating(ratingFilter)}점만 보기
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>

                        {showMyReview && (
                            <section className="mt-4">
                                <h2 className="mb-2 text-xl font-semibold">내 리뷰</h2>
                                {renderReview(myReview, 'my-review')}
                            </section>
                        )}

                        <div className="mt-4 grid gap-3">
                            {list.loading && list.items.length === 0 && <Skeleton height={140} borderRadius={8} />}
                            {list.error && reviewError(list.items.length === 0 ? list.reload : list.loadMore)}
                            {!list.loading && !list.error && otherReviews.length === 0 && !showMyReview && (
                                ratingFilter != null ? (
                                    <EmptyState
                                        title={`${formatRating(ratingFilter)}점 리뷰가 없습니다`}
                                        description="필터를 해제하면 모든 별점의 리뷰를 볼 수 있습니다."
                                        actionLabel="전체 리뷰 보기"
                                        onAction={() => setRatingFilter(null)}
                                    />
                                ) : emptyReviews
                            )}
                            {otherReviews.map((review) => renderReview(review))}
                        </div>
                        {!list.last && !list.error && (
                            <div className="mt-4 flex justify-center">
                                <Button variant="secondary" loading={list.loading} onClick={list.loadMore}>더 보기</Button>
                            </div>
                        )}
                    </div>

                    {/* 데스크톱 리뷰 탭 우측 사이드바: 별점 분포 필터와 동작 목록 유지 */}
                    <aside className="hidden space-y-6 lg:sticky lg:top-20 lg:block lg:self-start">
                        <Card>
                            <h2 className="mb-3 text-lg font-semibold">별점 분포</h2>
                            {summary ? (
                                <RatingHistogram
                                    distribution={summary.distribution}
                                    selectedRating={ratingFilter}
                                    onSelectRating={setRatingFilter}
                                />
                            ) : ratings.state === 'error' ? (
                                <ErrorNotice>평점 분포를 불러오지 못했습니다.</ErrorNotice>
                            ) : (
                                <Skeleton height={124} />
                            )}
                        </Card>
                        <div>
                            <ActionList items={actionItems} />
                            <div className="mt-2 flex flex-col items-start">
                                <AppleMusicLink href={data.storeUrl} />
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {actionSheetOpen && (
                <ActionSheet
                    title={releaseName.title}
                    sub={data.artist}
                    cover={cover}
                    items={actionItems}
                    footer={(
                        <div className="flex flex-col items-start gap-1">
                            <AppleMusicLink href={data.storeUrl} />
                            {actionError?.key === 'panel' && <ErrorNotice>{actionError.message}</ErrorNotice>}
                        </div>
                    )}
                    onClose={() => setActionSheetOpen(false)}
                />
            )}

            {listDialogOpen && (
                <AddToListDialog
                    type="ALBUM"
                    itunesId={Number(itunesCollectionId)}
                    targetTitle={data.title}
                    onClose={() => setListDialogOpen(false)}
                />
            )}

            {listenDialogOpen && (
                <ListenDialog
                    type="ALBUM"
                    itunesId={Number(itunesCollectionId)}
                    targetTitle={data.title}
                    defaultRelisten={listenCount > 0 || Boolean(myReview)}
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
                    initialRating={Number(dialog.review?.rating) || 0}
                    initialHeadline={dialog.review?.headline || ''}
                    initialComment={dialog.review?.comment || ''}
                    submitLabel={dialog.mode === 'edit' && !dialog.allowListen ? '저장' : '평가 등록'}
                    listenOption={dialog.mode === 'edit' && !dialog.allowListen ? null : { defaultRelisten: listenCount > 0 }}
                    onSubmit={submitReview}
                    onClose={() => {
                        setDialog(null)
                        showPendingToast()
                    }}
                />
            )}
        </PageShell>
    )
}
