import { useState, useEffect, useRef } from 'react'
import { Link, useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, Clock, Headphones, Heart, Link2, ListPlus, Play, Star } from 'lucide-react'
import api from '../api/axios'
import { createListen, listenSavedToast } from '../api/listens'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { toPreviewQueue, usePlayer } from '../context/playerState'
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
import SongPostsCard from '../components/song/SongPostsCard'
import LinkedVideo from '../components/song/LinkedVideo'
import AddToListDialog from '../components/lists/AddToListDialog'
import ListenDialog from '../components/listens/ListenDialog'
import RelatedLists from '../components/lists/RelatedLists'
import { isCanceled, useApiData } from '../hooks/useApiData'
import useEnterRow from '../hooks/useEnterRow'
import useLikes from '../hooks/useLikes'
import useListenLater from '../hooks/useListenLater'
import { usePagedList } from '../hooks/usePagedList'
import useToggleQueue from '../hooks/useToggleQueue'
import {
    ActionSheet,
    AvatarStack,
    BackButton,
    Button,
    Card,
    CoverArt,
    EmptyState,
    ErrorNotice,
    InfoGrid,
    ListenLinks,
    NowPlayingBars,
    PreviewCredit,
    RatingHistogram,
    RoundButton,
    ReviewCard,
    ReviewDialog,
    SectionHeader,
    SegmentedControl,
    Skeleton,
    LikeIcon,
} from '../components/ui'
import { coverAt } from '../utils/coverUrl'
import { isDirectEntry, replacedState } from '../utils/directEntry'
import { logError } from '../utils/logError'
import { deleteQuickRating, undoQuickRating } from '../utils/quickRatingUndo'
import { formatRating, roundToHalf } from '../utils/rating'
import { ratingSongIdOf } from '../utils/musicReview'
import { hasReviewText } from '../utils/reviewText'
import { quickRatedMessage, reviewDeletedMessage, reviewSavedMessage } from '../utils/reviewMessages'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery, { BELOW_LG } from '../hooks/useMediaQuery'
import useResumeRating from '../hooks/useResumeRating'
import { LIKE_FAILED } from '../utils/likes'
import { closeRow } from '../utils/listMotion'
import { loginMessage, loginPromptState } from '../utils/loginPrompt'
import { rateLoginState } from '../utils/resumeRating'
import { scrollKeyOf } from '../utils/scrollPositions'
import { genreLabel } from '../utils/genreLabel'

const NO_RECORD = { id: null, ratingSongId: null }
const emptyStatus = { liked: false, listenLater: false, reviewed: false, myReview: null, listenCount: 0, lastListenedOn: null }
const SORT_ITEMS = [
    { key: 'latest', label: '최신순' },
    { key: 'likes', label: '인기순' },
]
const REVIEW_PAGE_SIZE = 20
const POPULAR_COUNT = 3
// 홈의 인기 리뷰는 글이 있는 리뷰만. 별점만 남긴 평가를 거르고도 3개를 채우도록 좋아요순으로 넉넉히 받음
const POPULAR_POOL = 20

// 스토어에서 내려간 곡은 Apple 자산(커버, 미리듣기, 스토어 링크)을 쓰지 않는다.
const isStoreUnavailable = (song) => Boolean(song?.catalogStatus && song.catalogStatus !== 'ACTIVE')

const mapSongData = (rawSong = {}) => withoutStoreAssets({
    ...rawSong,
    trackName: rawSong.trackName || rawSong.title || '',
    artistName: rawSong.artistName || rawSong.artist || '',
    collectionName: rawSong.collectionName || rawSong.album || '',
    artworkUrl100: rawSong.artworkUrl100 || rawSong.imageUrl || null,
    primaryGenreName: rawSong.primaryGenreName || rawSong.genre || '',
    releaseDate: rawSong.releaseDate
        ? rawSong.releaseDate
        : rawSong.releaseYear
            ? new Date(rawSong.releaseYear, 0, 1).toISOString()
            : null,
    trackId: rawSong.itunesTrackId || rawSong.trackId || rawSong.id,
    itunesTrackId: rawSong.itunesTrackId || rawSong.trackId || null,
    previewUrl: rawSong.previewUrl || null,
    storeUrl: rawSong.storeUrl || rawSong.trackViewUrl || null,
    durationMs: rawSong.durationMs || rawSong.trackTimeMillis || null,
    likeCount: rawSong.likeCount || 0,
})

function withoutStoreAssets(song) {
    return isStoreUnavailable(song)
        ? { ...song, artworkUrl100: null, imageUrl: null, previewUrl: null, storeUrl: null }
        : song
}

const formatDuration = (ms) => {
    if (!ms) return null
    const total = Math.round(ms / 1000)
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

const formatYear = (dateString) => {
    if (!dateString) return null
    return new Date(dateString).getFullYear()
}

const resolveSongRecord = async (trackKey, signal) => {
    if (!trackKey) return null

    // 404는 아직 저장되지 않은 곡이므로 null, 그 밖의 오류는 호출한 쪽에서 처리한다.
    try {
        const response = await api.get(`/api/songs/itunes/${trackKey}`, { signal })
        return mapSongData(response.data)
    } catch (error) {
        if (error.response?.status !== 404) throw error
    }

    try {
        const fallbackResponse = await api.get(`/api/songs/${trackKey}`, { signal })
        return mapSongData(fallbackResponse.data)
    } catch (fallbackError) {
        if (fallbackError.response?.status === 404) return null
        throw fallbackError
    }
}

const fetchRatingSummary = async (ratingSongId, signal) => {
    const { data } = await api.get(`/api/songs/${ratingSongId}/ratings`, { signal })
    return {
        reviewCount: data.reviewCount || 0,
        writtenReviewCount: data.writtenReviewCount || 0,
        averageRating: data.averageRating || 0,
        distribution: data.distribution || [],
    }
}

// 저장되지 않은 판이면 같은 곡의 다른 판에서 내 평가만 가져옴. 좋아요·나중에 듣기·들은 날은 판마다 따로
const fetchSongStatus = async (songId, ratingSongId, signal) => {
    const { data } = await api.get(`/api/songs/${songId ?? ratingSongId}/status`, { signal })
    return songId ? { ...emptyStatus, ...data } : { ...emptyStatus, reviewed: data.reviewed, myReview: data.myReview }
}

export default function SongDetailPage() {
    const { itunesTrackId } = useParams()
    const location = useLocation()
    const navigate = useNavigate()
    const { user } = useAuth()
    const [searchParams, setSearchParams] = useSearchParams()
    const tab = searchParams.get('tab') === 'reviews' ? 'reviews' : 'home'

    const [songInfo, setSongInfo] = useState(() =>
        location.state?.track ? mapSongData(location.state.track) : null
    )
    const [resolvedSongRecord, setResolvedSongRecord] = useState(() => ({
        trackKey: itunesTrackId,
        id: location.state?.track?.id || null,
        ratingSongId: ratingSongIdOf(location.state?.track),
    }))
    const { id: resolvedSongId, ratingSongId } = resolvedSongRecord.trackKey === itunesTrackId
        ? resolvedSongRecord
        : NO_RECORD
    const [songLoading, setSongLoading] = useState(true)
    useDocumentTitle(songInfo?.trackName
        ? (tab === 'reviews' ? `${songInfo.trackName} 리뷰` : `${songInfo.trackName} · ${songInfo.artistName}`)
        : '곡 상세')
    const [songLoadError, setSongLoadError] = useState(false)
    const [retryKey, setRetryKey] = useState(0)
    const pressSongLike = useToggleQueue()
    const { withLike, toggleLike } = useLikes()
    const { listRef: reviewRowsRef, enter: enterReview } = useEnterRow()
    const [songError, setSongError] = useState('')

    const [ratingSummary, setRatingSummary] = useState(null)
    const [summaryError, setSummaryError] = useState(false)
    const [actionError, setActionError] = useState(null)
    const [status, setStatus] = useState(emptyStatus)
    const [likeCount, setLikeCount] = useState(location.state?.track?.likeCount || 0)
    const [videoId, setVideoId] = useState(null)
    const [reviewSort, setReviewSort] = useState('latest')
    const [ratingFilter, setRatingFilter] = useRatingFilter()
    // 리뷰 화면의 내 평점은 좁으면 분포 카드 안, 넓으면 옆 칸. 숨긴 쪽에도 별 입력이 남지 않도록 하나만 그림
    const belowLg = useMediaQuery(BELOW_LG)
    // 리뷰 탭은 열 때 페이지 단위로 이어 받고, 홈의 인기 리뷰는 좋아요순 상위 몇 건만 따로 조회.
    // 별점 필터는 서버가 거르므로 요청 주소에 넣어, 정렬과 마찬가지로 바뀌면 진행 중 요청을 버리고 첫 페이지부터 다시 받음
    // 리뷰 탭과 인기 리뷰는 글이 있는 것만(hasText). 별점만 남긴 평가는 분포와 평가 수에만 모임
    const ratingQuery = ratingFilter == null ? '' : `&rating=${ratingFilter}`
    const reviewList = usePagedList(ratingSongId && tab === 'reviews' ? `/api/reviews?songId=${ratingSongId}&hasText=true&sort=${reviewSort}${ratingQuery}` : null, REVIEW_PAGE_SIZE)
    const popular = useApiData(ratingSongId ? `/api/reviews?songId=${ratingSongId}&hasText=true&sort=likes&size=${POPULAR_POOL}` : null)
    const [dialog, setDialog] = useState(null)
    const [listDialogOpen, setListDialogOpen] = useState(false)
    const [listenDialogOpen, setListenDialogOpen] = useState(false)
    // '동작 더 보기'를 누른 단추. 열려 있는 동안만 값이 있음
    const [menuAnchor, setMenuAnchor] = useState(null)
    const toast = useToast()
    const player = usePlayer()
    // 대화상자가 닫힌 뒤 띄울 토스트: { message, action? }
    const pendingToastRef = useRef(null)
    const [reviewActionLoadingId, setReviewActionLoadingId] = useState(null)
    const [quickRatingBusy, setQuickRatingBusy] = useState(false)
    const [quickRatingError, setQuickRatingError] = useState('')
    const tabReviewCount = (!songLoading && !ratingSongId && !songLoadError) ? 0 : (ratingSummary?.writtenReviewCount ?? null)
    const ratingOnly = useRatingOnlyPeople(
        ratingSongId && tab === 'reviews' ? `/api/songs/${ratingSongId}/raters/rating-only` : null, ratingSummary, ratingFilter)
    // 저장된 곡은 itunesCollectionId, iTunes 조회 결과는 collectionId로 온다.
    const collectionId = songInfo?.itunesCollectionId || songInfo?.collectionId || null
    const albumLink = collectionId ? `/albums/${collectionId}` : null
    const album = useApiData(albumLink ? `/api/albums/${collectionId}` : null)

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

    // 로그인 후 이 곡으로 돌아오도록 현재 위치를 넘김. 로그인하면 기록이 하나 늘어
    // 한 칸 뒤가 첫 화면이 아니게 되므로 fromDetail은 빼고 넘김
    const loginReturn = location.state?.fromDetail ? { ...location, state: null } : location
    const loginSubject = { title: songInfo?.trackName, cover: songInfo?.artworkUrl100 }
    const requireLogin = (message) => navigate('/login', { state: loginPromptState(loginReturn, loginSubject, message) })
    // 평가하려던 경우에는 고른 별점까지 넘겨 돌아온 뒤 평가 창에 채움
    const requireRateLogin = (rating) => navigate('/login', { state: rateLoginState(loginReturn, loginSubject, rating) })

    const refreshSummary = async (record) => {
        try {
            setRatingSummary(await fetchRatingSummary(record.ratingSongId))
            setSummaryError(false)
        } catch (error) {
            logError('Failed to fetch rating summary', error)
            setSummaryError(true)
        }
    }

    const refreshStatus = async (record) => {
        if (!user) return
        try {
            setStatus(await fetchSongStatus(record.id, record.ratingSongId))
        } catch (error) {
            logError('Failed to fetch song status', error)
        }
    }

    // 내 리뷰가 생기거나 빠지면 뒤 페이지 경계가 밀리므로 더 보기로 읽은 범위를 처음부터 다시 받음
    const refreshReviews = () => {
        reviewList.refresh()
        popular.retry()
    }

    // 아직 저장되지 않았던 곡은 평가하거나 들은 날을 남긴 뒤 번호가 생김.
    // 다른 판의 평가를 보고 있었으면 같은 목록을 처음부터 다시 받지 않도록 그 번호를 유지
    const ensureSongRecord = async () => {
        if (resolvedSongId) return resolvedSongRecord

        const resolvedSong = await resolveSongRecord(itunesTrackId).catch(() => null)
        if (!resolvedSong?.id) return { ...NO_RECORD, ratingSongId }

        const record = {
            trackKey: itunesTrackId,
            id: resolvedSong.id,
            ratingSongId: ratingSongId ?? ratingSongIdOf(resolvedSong),
        }
        setSongInfo((prev) => ({ ...(prev || {}), ...resolvedSong }))
        setResolvedSongRecord(record)
        return record
    }

    // 내 평가가 바뀐 뒤 내 상태와 평가 요약을 서버 값으로 맞춤
    const refreshRating = async (record) => {
        if (record.ratingSongId) await Promise.allSettled([refreshStatus(record), refreshSummary(record)])
    }

    const userId = user?.id ?? null

    // 좋아요·나중에 듣기·내 평가는 곡을 먼저 그린 뒤 따로 조회. 회원이나 곡이 바뀌면 이전 값 비움
    const statusScope = `${userId ?? ''}:${itunesTrackId}`
    const [statusScopeSeen, setStatusScopeSeen] = useState(statusScope)
    const [statusLoadedFor, setStatusLoadedFor] = useState(null)
    if (statusScope !== statusScopeSeen) {
        setStatusScopeSeen(statusScope)
        setStatus(emptyStatus)
    }
    const statusSongId = resolvedSongId ?? ratingSongId
    const statusKey = userId && statusSongId ? `${userId}:${statusSongId}` : null
    const statusPending = statusKey !== null && statusLoadedFor !== statusKey
    // 곡이나 내 평가를 확인하기 전에는 기존 평가를 모른 채 새로 만들 수 있어 좋아요·나중에 듣기·평가를 잠금.
    // 비로그인은 확인할 내 상태가 없어 조회 중에도 열어 둠
    const actionsLocked = songLoadError || statusPending || (Boolean(user) && songLoading)

    useEffect(() => {
        if (!itunesTrackId) {
            navigate('/songs')
            return undefined
        }
        const controller = new AbortController()

        const fetchSongDetails = async () => {
            setSongLoading(true)
            setSongError('')
            setVideoId(null)

            let dbSong
            try {
                dbSong = await resolveSongRecord(itunesTrackId, controller.signal)
            } catch (error) {
                if (isCanceled(error, controller.signal)) return
                logError('Failed to resolve song record', error)
                setSongLoadError(true)
                setSongLoading(false)
                return
            }

            if (controller.signal.aborted) return
            setSongLoadError(false)

            if (!dbSong) {
                setSongError('곡 정보를 찾을 수 없습니다')
                setSongLoading(false)
                return
            }

            setSongInfo(dbSong)
            setResolvedSongRecord({ trackKey: itunesTrackId, id: dbSong.id || null, ratingSongId: ratingSongIdOf(dbSong) })
            setLikeCount(dbSong.likeCount || 0)
            setSongLoading(false)
        }

        fetchSongDetails()

        return () => controller.abort()
    }, [itunesTrackId, navigate, retryKey])

    useEffect(() => {
        if (!statusKey) return undefined
        const controller = new AbortController()
        fetchSongStatus(resolvedSongId, ratingSongId, controller.signal)
            .then((loaded) => {
                if (controller.signal.aborted) return
                setStatus(loaded)
                setStatusLoadedFor(statusKey)
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('Failed to fetch song status', error)
                setStatusLoadedFor(statusKey)
            })
        return () => controller.abort()
    }, [statusKey, resolvedSongId, ratingSongId])

    useEffect(() => {
        if (!ratingSongId) return undefined

        const controller = new AbortController()

        const loadSummary = async () => {
            try {
                const summary = await fetchRatingSummary(ratingSongId, controller.signal)
                if (controller.signal.aborted) return
                setRatingSummary(summary)
                setSummaryError(false)
            } catch (error) {
                if (isCanceled(error, controller.signal)) return
                logError('Failed to fetch rating summary', error)
                setSummaryError(true)
            }
        }

        loadSummary()

        return () => controller.abort()
    }, [ratingSongId])

    const handleToggleLike = async () => {
        if (!user) {
            requireLogin(loginMessage.like('이 곡'))
            return
        }

        setActionError(null)
        const result = await pressSongLike(itunesTrackId, {
            on: status.liked,
            show: (liked) => {
                setStatus((prev) => ({ ...prev, liked }))
                setLikeCount((prev) => Math.max(prev + (liked ? 1 : -1), 0))
            },
            send: async () => {
                const { id: songId } = await ensureSongRecord()
                if (!songId) throw new Error('곡 번호를 찾지 못함')
                await api.post(`/api/songs/${songId}/like`)
            },
        })
        if (!result?.error) return
        logError('Like failed', result.error)
        if (result.reverted) setActionError({ key: 'panel', message: LIKE_FAILED })
    }

    // 모달이 닫힌 뒤에 띄워야 배경막 아래에 가려지지 않음
    const showPendingToast = () => {
        if (!pendingToastRef.current) return
        toast(pendingToastRef.current.message, { action: pendingToastRef.current.action })
        pendingToastRef.current = null
    }

    // 나중에 듣기와 들은 기록은 iTunes 번호로 동작하므로 아직 저장되지 않은 곡도 쓸 수 있음
    const listenTargetId = Number(songInfo?.itunesTrackId || songInfo?.trackId || itunesTrackId)

    const toggleListenLater = useListenLater({
        type: 'SONG',
        itunesId: listenTargetId,
        on: status.listenLater,
        show: (listenLater) => setStatus((prev) => ({ ...prev, listenLater })),
        onError: (message) => setActionError(message ? { key: 'panel', message } : null),
    })
    const handleToggleListenLater = () => {
        if (user) toggleListenLater()
        else requireLogin(loginMessage.listenLater('이 곡'))
    }

    const openListenDialog = () => {
        if (!user) {
            requireLogin(loginMessage.listen())
            return
        }
        setListenDialogOpen(true)
    }

    // 저장 직후 상태를 다시 읽어 기록 수와 나중에 듣기 해제를 반영. 저장되지 않았던 곡은 이때 만들어짐
    const handleListenSaved = async (result) => {
        pendingToastRef.current = listenSavedToast(result)
        const record = await ensureSongRecord()
        if (record.id) await refreshStatus(record)
    }

    const handleToggleReviewLike = async (review) => {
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

    // rating은 로그인하고 돌아와 이어서 열 때만. 이미 남긴 평가가 있으면 수정 창에 새로 고른 별점을 채움
    const showReviewDialog = (rating = 0) => {
        if (status.myReview) {
            setDialog({
                mode: 'edit',
                review: status.myReview,
                allowListen: !hasReviewText(status.myReview) && status.listenCount === 0,
                rating,
            })
            return
        }
        setDialog({ mode: 'create', rating })
    }

    const openReviewDialog = () => {
        if (user) showReviewDialog()
        else requireRateLogin()
    }

    useResumeRating(Boolean(user) && Boolean(songInfo) && !songLoading && !songLoadError && !statusPending, showReviewDialog)

    const submitNewReview = async (rating, comment, listen, headline) => {
        if (status.reviewed) return '이미 이 곡을 평가했습니다.'
        if (!songInfo) return '곡 정보를 불러오지 못했습니다.'

        const payload = {
            ...(listen ? { listenedOn: listen.listenedOn } : {}),
            itunesTrackId: songInfo.itunesTrackId || songInfo.trackId,
            title: songInfo.trackName,
            artist: songInfo.artistName,
            album: songInfo.collectionName,
            imageUrl: songInfo.artworkUrl100,
            releaseYear: formatYear(songInfo.releaseDate),
            genre: songInfo.primaryGenreName,
            rating,
            headline,
            comment,
        }

        let created
        try {
            created = (await api.post('/api/reviews', payload)).data
        } catch (error) {
            logError('Review submit failed', error)
            return error.response?.data?.message || '평가를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }

        const refreshAll = async () => {
            const record = await ensureSongRecord()
            if (!record.ratingSongId) return
            refreshReviews()
            await refreshRating(record)
        }
        enterReview(created?.id)
        refreshAll()
        const withText = hasReviewText({ headline, comment })
        pendingToastRef.current = {
            message: reviewSavedMessage({ listened: Boolean(listen), withText, removed: created?.removedFromListenLater }),
            action: withText && created?.id ? { label: '리뷰 보기', to: `/reviews/${created.id}` } : undefined,
        }
        return ''
    }

    const submitReviewEdit = async (reviewId, rating, comment, headline, listen) => {
        try {
            const response = await api.put(`/api/reviews/${reviewId}`, { rating, headline, comment })
            enterReview(reviewId)
            // 리뷰 탭은 글 있는 것만이라 글을 지우거나 새로 더하면 목록에서 빠지고 들어오도록 첫 페이지부터 다시 받음
            if (hasReviewText(response.data) && reviewList.items.some((review) => review.id === reviewId)) {
                reviewList.mutate((items) => items.map((review) => (review.id === reviewId ? response.data : review)))
            } else {
                reviewList.refresh()
            }
            setStatus((prev) => (prev.myReview?.id === reviewId ? { ...prev, myReview: response.data } : prev))
            if (listen) {
                await createListen({
                    type: 'SONG',
                    itunesId: listenTargetId,
                    listenedOn: listen.listenedOn,
                })
            }
        } catch (error) {
            logError('Review update failed', error)
            return error.response?.data?.message || '평가를 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }

        popular.retry()
        // 별점 필터 중에는 바뀐 별점으로 내 리뷰가 결과에 들고 나 뒤 페이지 경계가 밀림
        if (ratingFilter != null) reviewList.refresh()
        ensureSongRecord().then(refreshRating)
        pendingToastRef.current = {
            message: reviewSavedMessage({ edited: true, listened: Boolean(listen), withText: hasReviewText({ headline, comment }) }),
        }
        return ''
    }

    // 첫 기록으로 곡이 막 저장됐으면 곡 번호는 조회로 확보
    const resyncQuickRating = async () => {
        refreshReviews()
        refreshRating(await ensureSongRecord())
    }

    // 히어로 별 클릭 즉시 평점 저장 후 토스트에서 리뷰 작성·수정 창으로 연결
    const handleQuickRate = async (rating) => {
        if (!user) {
            requireRateLogin(rating)
            return false
        }
        if (quickRatingBusy || !songInfo) return false
        setQuickRatingBusy(true)
        setQuickRatingError('')
        try {
            const existing = status.myReview
            let saved
            if (existing) {
                saved = (await api.put(`/api/reviews/${existing.id}`, {
                    rating,
                    headline: existing.headline || '',
                    comment: existing.comment || '',
                })).data
                reviewList.mutate((items) => items.map((review) => (review.id === existing.id ? saved : review)))
                setStatus((prev) => ({ ...prev, myReview: saved }))
                const prevRating = Number(existing.rating)
                const undo = () => undoQuickRating({
                    request: async () => {
                        const restored = (await api.put(`/api/reviews/${existing.id}`, {
                            rating: prevRating,
                            headline: existing.headline || '',
                            comment: existing.comment || '',
                        })).data
                        reviewList.mutate((items) => items.map((review) => (review.id === existing.id ? restored : review)))
                        setStatus((prev) => ({ ...prev, myReview: restored }))
                    },
                    successMessage: '이전 별점으로 되돌렸습니다.',
                    toast,
                    resync: resyncQuickRating,
                    logLabel: 'Quick rating undo failed',
                })
                const hasText = hasReviewText(existing)
                toast(`${formatRating(rating)}점으로 수정했습니다.`, {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: hasText ? '리뷰 수정' : '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: !hasText }),
                    },
                })
            } else {
                saved = (await api.post('/api/reviews', {
                    itunesTrackId: songInfo.itunesTrackId || songInfo.trackId,
                    title: songInfo.trackName,
                    artist: songInfo.artistName,
                    album: songInfo.collectionName,
                    imageUrl: songInfo.artworkUrl100,
                    releaseYear: formatYear(songInfo.releaseDate),
                    genre: songInfo.primaryGenreName,
                    rating,
                    headline: '',
                    comment: '',
                })).data
                setStatus((prev) => ({ ...prev, reviewed: true, myReview: saved }))
                const undo = () => undoQuickRating({
                    request: async () => {
                        await deleteQuickRating(saved, 'SONG', listenTargetId)
                        reviewList.mutate((items) => items.filter((review) => review.id !== saved.id))
                        setStatus((prev) => ({ ...prev, reviewed: false, myReview: null }))
                    },
                    successMessage: '별점 기록을 되돌렸습니다.',
                    toast,
                    resync: resyncQuickRating,
                    logLabel: 'Quick rating undo failed',
                })
                toast(quickRatedMessage(rating, saved.removedFromListenLater), {
                    secondaryAction: { label: '되돌리기', onClick: undo },
                    action: {
                        label: '리뷰 쓰기',
                        onClick: () => setDialog({ mode: 'edit', review: saved, allowListen: true }),
                    },
                })
            }
            await resyncQuickRating()
            return true
        } catch (error) {
            logError('Quick rating failed', error)
            setQuickRatingError(error.response?.data?.message || '별점을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            return false
        } finally {
            setQuickRatingBusy(false)
        }
    }

    const handleDeleteReview = async (reviewId, row = null) => {
        setReviewActionLoadingId(reviewId)
        setActionError(null)
        try {
            const deleting = status.myReview?.id === reviewId ? status.myReview : reviewList.items.find((review) => review.id === reviewId)
            await api.delete(`/api/reviews/${reviewId}`)
            await closeRow(row)
            reviewList.mutate((items) => items.filter((review) => review.id !== reviewId))
            setStatus((prev) => ({ ...prev, reviewed: false, myReview: null }))
            toast(reviewDeletedMessage(hasReviewText(deleting)))
            refreshReviews()
            if (ratingSongId) {
                await refreshSummary(resolvedSongRecord)
            }
        } catch (error) {
            logError('Review delete failed', error)
            setActionError({
                key: reviewId,
                message: error.response?.data?.message || '리뷰를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.',
            })
        } finally {
            setReviewActionLoadingId(null)
        }
    }

    // 관리자가 남의 리뷰를 숨긴 뒤. 내 평가 상태는 그대로 두고 줄과 별점 집계만 새로 맞춤
    const handleReviewHidden = async (reviewId, row) => {
        await closeRow(row)
        reviewList.mutate((items) => items.filter((review) => review.id !== reviewId))
        refreshReviews()
        if (ratingSongId) await refreshSummary(resolvedSongRecord)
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

    const direct = isDirectEntry(location)
    const goBack = () => {
        // 외부에서 바로 들어온 경우에는 되돌아갈 기록이 없어 곡 목록으로 이동
        if (direct) {
            navigate('/songs')
        } else {
            navigate(-1)
        }
    }
    const backButton = (
        <BackButton
            onClick={goBack}
            label={location.state?.backLabel || (direct ? '음악' : '뒤로')}
        />
    )

    if (!songInfo) {
        if (songLoading) {
            return <DetailSkeleton label="곡 정보" top={backButton} metaLines={2} tools={4} digLabel="이 곡에서 디깅" />
        }
        if (songLoadError) {
            return (
                <div className="mx-auto max-w-[1200px] px-5 pb-16 pt-10 md:px-10">
                    <EmptyState
                        titleAs="h1"
                        role="alert"
                        title="곡 정보를 불러오지 못했습니다"
                        description="네트워크 상태를 확인하고 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={() => { setSongLoading(true); setRetryKey((key) => key + 1) }}
                    />
                </div>
            )
        }
        return (
            <div className="mx-auto max-w-[1200px] px-5 pb-16 pt-10 md:px-10">
                <EmptyState titleAs="h1" title={songError || '곡 정보를 찾을 수 없습니다'} description="주소를 확인하거나 곡을 다시 검색해 주세요." actionLabel="음악 찾기" actionTo="/songs" />
            </div>
        )
    }

    const myReview = status.myReview
    // 페이지 사이에 다른 사람의 새 리뷰가 끼면 경계의 리뷰가 두 번 올 수 있어 id마다 한 번만
    const seenReviewIds = new Set()
    const otherReviews = reviewList.items.filter((review) => {
        if (review.id === myReview?.id || seenReviewIds.has(review.id)) return false
        seenReviewIds.add(review.id)
        return true
    })
    // 목록은 서버가 글 유무와 별점으로 거르고, 따로 받은 내 리뷰만 여기서 같은 기준으로 확인
    const showMyReview = hasReviewText(myReview) && (ratingFilter == null || roundToHalf(Number(myReview.rating)) === ratingFilter)
    const hasLoadedReviews = reviewList.items.length > 0
    // 별점만 남긴 평가는 카드가 없어 삭제 실패를 '내 별점'에서 알림
    const ratingDeleteError = myReview && !hasReviewText(myReview) && actionError?.key === myReview.id ? actionError.message : ''
    const myRatingProps = {
        myRating: myReview ? Number(myReview.rating) : 0,
        onQuickRate: handleQuickRate,
        ratingBusy: quickRatingBusy,
        ratingError: quickRatingError || ratingDeleteError,
        locked: actionsLocked,
        onDelete: myReview ? () => handleDeleteReview(myReview.id) : undefined,
        deleting: Boolean(myReview && reviewActionLoadingId === myReview.id),
        withText: hasReviewText(myReview),
        signedIn: Boolean(user),
    }
    const isUnsavedSong = !songLoading && !resolvedSongId && !songLoadError
    // 같은 곡의 어느 판도 저장되지 않았으면 조회할 평점·리뷰가 없으므로 0건으로 확정
    const hasNoRatings = !songLoading && !ratingSongId && !songLoadError
    const summaryFailed = summaryError || songLoadError
    const retrySummary = () => {
        if (songLoadError) {
            setSongLoading(true)
            setRetryKey((key) => key + 1)
        } else if (ratingSongId) {
            refreshSummary(resolvedSongRecord)
        }
    }
    const summaryData = hasNoRatings ? { reviewCount: 0, averageRating: 0, distribution: [] } : ratingSummary
    const listLoading = !hasNoRatings && reviewList.loading
    const listFailed = !hasNoRatings && reviewList.error
    const noWrittenReviews = !listLoading && !listFailed && otherReviews.length === 0 && !showMyReview
    const reviewsHeader = reviewsHeading({
        name: songInfo.trackName || '제목 정보 없음',
        writtenCount: tabReviewCount,
        ratingFilter,
        shownCount: (showMyReview ? 1 : 0) + otherReviews.length,
        complete: reviewList.last && !listLoading && !listFailed,
    })
    const popularReviews = hasNoRatings ? [] : (popular.data?.content || []).filter(hasReviewText).slice(0, POPULAR_COUNT)
    const popularLoading = !hasNoRatings && popular.state === 'loading'
    const popularFailed = !hasNoRatings && popular.state === 'error'
    // 저장된 곡은 itunesArtistId, iTunes 조회 결과는 artistId로 온다.
    const artistId = songInfo.itunesArtistId || songInfo.artistId
    const artistIdQuery = artistId ? `?id=${artistId}` : ''
    const artworkUrl = songInfo.artworkUrl100 ? coverAt(songInfo.artworkUrl100, 600) : null
    const writeLabel = !user ? '로그인하고 평가하기' : myReview ? '내 평가 수정' : '평가하기'
    const albumTracks = album.data?.tracks || []
    const currentTrack = albumTracks.find((track) => String(track.itunesTrackId) === String(listenTargetId))
    const trackLine = songInfo.collectionName
        ? `${songInfo.collectionName}${currentTrack?.trackNumber ? `의 ${currentTrack.trackNumber}번 트랙` : ' 수록'}`
        : null
    // 한 곡짜리 앨범은 지금 이 곡뿐이라 수록곡 목록을 따로 두지 않음
    const showTracklist = albumTracks.length > 1
    const tracklistHeading = `${songInfo.collectionName || '앨범'} 수록곡`

    // 앨범 수록곡 응답에 미리듣기 주소가 있어 앨범 순서대로 이어 듣기. 앨범 정보가 없으면 이 곡 하나만 재생
    const previewUrl = isStoreUnavailable(songInfo) ? null : currentTrack?.previewUrl || songInfo.previewUrl || null
    const albumQueue = toPreviewQueue(albumTracks, { cover: album.data?.imageUrl })
    const ownTrackId = String(songInfo.itunesTrackId || itunesTrackId)
    const previewQueue = albumQueue.some((item) => item.id === ownTrackId)
        ? albumQueue
        : previewUrl
            ? [{ id: ownTrackId, title: songInfo.trackName, artist: songInfo.artistName, cover: songInfo.artworkUrl100, previewUrl, to: `/songs/${ownTrackId}` }]
            : []
    const previewLoaded = player.isCurrent(ownTrackId)
    const previewPlaying = previewLoaded && player.playing
    const togglePreview = () => {
        if (previewLoaded) {
            player.toggle()
            return
        }
        const index = previewQueue.findIndex((item) => item.id === ownTrackId)
        if (index >= 0) player.play(previewQueue, index)
    }
    // 앨범을 받기 전에는 미리듣기가 있는지 몰라 단추 자리를 비활성으로 잡아 둠
    const previewPending = !previewUrl && !isStoreUnavailable(songInfo) && (songLoading || (Boolean(albumLink) && album.state === 'loading'))
    const metaParts = [formatYear(songInfo.releaseDate), formatDuration(songInfo.durationMs), genreLabel(songInfo.primaryGenreName)].filter(Boolean)

    const openListDialog = () => {
        if (!user) {
            requireLogin(loginMessage.addToList('이 곡'))
            return
        }
        setListDialogOpen(true)
    }

    // 머리의 '동작 더 보기'에 들어가는 항목. 좋아요·리스트에 담기·나중에 듣기는 머리의 둥근 단추
    const moreItems = [
        {
            key: 'listen',
            label: status.listenCount > 0 ? `들은 날 기록 · ${status.listenCount}회` : '들은 날 기록',
            leading: <Headphones className="h-4 w-4" aria-hidden="true" />,
            onClick: openListenDialog,
            disabled: actionsLocked,
        },
        { key: 'copy', label: '링크 복사', leading: <Link2 className="h-4 w-4" aria-hidden="true" />, onClick: copyLink },
    ]

    const reviewsError = (onRetry, message = '리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', className = '') => (
        <div className={`flex items-center gap-2 ${className}`}>
            <ErrorNotice>{message}</ErrorNotice>
            <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
        </div>
    )

    const reviewProps = (review) => ({
        review: withLike(review),
        isOwner: Boolean(user) && user.username === review.username,
        mine: review.id === myReview?.id,
        busy: reviewActionLoadingId === review.id,
        error: actionError?.key === review.id ? actionError.message : '',
        onToggleLike: () => handleToggleReviewLike(review),
        onEdit: () => setDialog({ mode: 'edit', review }),
        onDelete: (event) => handleDeleteReview(review.id, event.currentTarget.closest('li')),
        onHidden: (row) => handleReviewHidden(review.id, row),
    })

    const emptyReviews = (
        <EmptyState
            title="아직 리뷰가 없습니다"
            description={status.myReview && !hasReviewText(status.myReview) ? '남긴 별점에 감상을 더하면 첫 리뷰가 됩니다.' : '이 곡을 들었다면 첫 리뷰를 남겨 주세요.'}
            actionLabel={user ? '리뷰 쓰기' : '로그인하고 평가하기'}
            onAction={openReviewDialog}
        />
    )

    return (
        <div className="pb-8 md:pb-16">
            <DetailCoverHead
                cover={artworkUrl}
                label="곡 정보"
                top={(
                    <>
                        {backButton}
                        {albumLink && (
                            <Link
                                to={albumLink}
                                className="mb-more inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-full px-3 text-sm font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                            >
                                앨범 보기
                                <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                            </Link>
                        )}
                    </>
                )}
                art={albumLink ? (
                    <Link to={albumLink} aria-label={`${songInfo.collectionName || '앨범'} 앨범 보기`} className="block rounded-[10px]">
                        <CoverArt src={artworkUrl} alt="" priority shadow="mb-cover-lift-head" className="w-full" />
                    </Link>
                ) : (
                    <CoverArt src={artworkUrl} alt={`${songInfo.trackName || '곡'} 커버`} priority shadow="mb-cover-lift-head" className="w-full" />
                )}
                actions={(
                    <>
                        <HeadActionRow
                            dig={artistId || songLoading ? { label: '이 곡에서 디깅', artistId } : null}
                            onMore={setMenuAnchor}
                            moreOpen={Boolean(menuAnchor)}
                            tools={(
                                <>
                                    <RoundButton
                                        tone="cover"
                                        label={isUnsavedSong ? '리뷰를 남기면 좋아요를 쓸 수 있습니다' : `좋아요 ${likeCount}`}
                                        caption="좋아요"
                                        pressed={isUnsavedSong ? undefined : status.liked}
                                        aria-disabled={isUnsavedSong || undefined}
                                        disabled={actionsLocked}
                                        onClick={isUnsavedSong ? undefined : handleToggleLike}
                                    >
                                        <LikeIcon icon={Heart} liked={status.liked} />
                                    </RoundButton>
                                    <RoundButton tone="cover" label="리스트에 담기" caption="리스트" onClick={openListDialog}>
                                        <ListPlus aria-hidden="true" />
                                    </RoundButton>
                                    <RoundButton
                                        tone="cover"
                                        label={status.listenLater ? '나중에 듣기 해제' : '나중에 듣기'}
                                        caption="나중에"
                                        active={status.listenLater}
                                        disabled={actionsLocked}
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
                                disabled={actionsLocked || Boolean(myReview && reviewActionLoadingId === myReview.id)}
                                onClick={openReviewDialog}
                            >
                                <Star className="h-4 w-4 fill-current" aria-hidden="true" />
                                {writeLabel}
                            </Button>
                            {(previewUrl || previewPending) && (
                                <Button
                                    variant="coverLine"
                                    size="lg"
                                    className={HEAD_PILL}
                                    disabled={!previewUrl}
                                    onClick={togglePreview}
                                    aria-label={previewPlaying ? `${songInfo.trackName} 미리듣기 일시정지` : `${songInfo.trackName} 미리듣기`}
                                >
                                    {previewPlaying
                                        ? <NowPlayingBars />
                                        : <Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                                    {previewPlaying ? '일시정지' : '미리듣기'}
                                </Button>
                            )}
                        </HeadActionRow>
                        <HeadActionError>{actionError?.key === 'panel' ? actionError.message : ''}</HeadActionError>
                    </>
                )}
            >
                <h1 className={HEAD_TITLE}>
                    {songInfo.trackName || '제목 정보 없음'}
                </h1>
                {songInfo.artistName && (
                    <Link
                        to={`/artists/${encodeURIComponent(songInfo.artistName)}${artistIdQuery}`}
                        className={HEAD_ARTIST}
                    >
                        {songInfo.artistName}
                        <ChevronRight className="mb-more-arrow h-5 w-5" aria-hidden="true" />
                    </Link>
                )}
                {(trackLine || metaParts.length > 0) && (
                    <p className={HEAD_META}>
                        {trackLine && (albumLink
                            ? <Link to={albumLink} className="mb-hit rounded underline decoration-mb-border underline-offset-4 hover:decoration-current">{trackLine}</Link>
                            : trackLine)}
                        {/* 좁은 폭은 앨범 줄과 나눔. 트랙 번호가 늦게 붙어도 줄 수가 바뀌지 않아 아래 단추가 밀리지 않음 */}
                        {trackLine && metaParts.length > 0 && <span className="max-lg:hidden [@media(max-height:500px)]:md:inline"> · </span>}
                        <span className="max-lg:block [@media(max-height:500px)]:md:inline"><MetaParts parts={metaParts} /></span>
                    </p>
                )}
                <p className={HEAD_SCORE}>
                    {summaryData && (
                        <>
                            {summaryData.reviewCount > 0 && <HeadAverage value={summaryData.averageRating} />}
                            <span className="text-sm text-mb-text-2">
                                {/* 별점만 남긴 평가도 세는 수라 '평가'. 0개면 아래 통합 타일이 안내 */}
                                {summaryData.reviewCount > 0 ? `평가 ${summaryData.reviewCount}개` : '아직 평가가 없습니다'}
                                {/* 저장 안 된 곡은 좋아요 단추가 비활성인 이유를 단추 가까이에 */}
                                {isUnsavedSong ? ' · 리뷰를 남기면 좋아요를 쓸 수 있습니다' : ` · 좋아요 ${likeCount}`}
                            </span>
                        </>
                    )}
                </p>
            </DetailCoverHead>

            <div className="mx-auto max-w-[1200px] px-5 md:px-10">
                <div ref={bodyStartRef} aria-hidden="true" />
                {isStoreUnavailable(songInfo) && (
                    <p role="status" className="mb-tile mt-8 px-5 py-4 text-sm text-mb-text-2">
                        이 곡은 현재 Apple Music에서 제공되지 않아 커버와 스토어 링크를 보여 주지 않습니다. 남겨 둔 리뷰는 그대로 볼 수 있습니다.
                    </p>
                )}
                {tab === 'home' ? (
                    <div key="home" className="mb-tab-panel">
                        <section className="mt-8 md:mt-10">
                            <SectionHeader title="평가 및 리뷰" />
                            <RatingSummary
                                summary={summaryData}
                                failed={summaryFailed}
                                onRetry={retrySummary}
                                onSelectRating={openReviews}
                                onOpenReviews={(opener) => openReviews(null, opener)}
                                {...myRatingProps}
                                onWrite={openReviewDialog}
                                writeLabel={user ? '리뷰 쓰기' : '로그인하고 리뷰 쓰기'}
                            >
                                <AvatarStack
                                    followedUrl={ratingSongId ? `/api/songs/${ratingSongId}/raters/followed` : null}
                                    total={summaryData?.reviewCount}
                                    shownIds={popularLoading && popularReviews.length === 0 ? null : popularReviews.map((review) => review.userId)}
                                    className="mt-3"
                                />
                            </RatingSummary>
                            {/* 평가가 하나도 없으면 위 통합 타일이 리뷰 빈 상태까지 맡음 */}
                            {summaryData?.reviewCount > 0 && (
                                <div className="mt-10">
                                    {(popularLoading || popularFailed || popularReviews.length > 0) && (
                                        <SectionHeader sub title="인기 리뷰" onMore={() => openReviews()} />
                                    )}
                                    {popularLoading && popularReviews.length === 0 && <Skeleton height={160} borderRadius={18} />}
                                    {popularFailed && reviewsError(popular.retry)}
                                    {!popularLoading && !popularFailed && popularReviews.length === 0 && (
                                        <ReviewPrompt
                                            title="아직 글로 남긴 리뷰가 없습니다."
                                            description="이 곡의 첫 리뷰를 남겨 주세요."
                                            actionLabel={user ? '리뷰 쓰기' : '로그인하고 리뷰 쓰기'}
                                            onAction={openReviewDialog}
                                        />
                                    )}
                                    {popularReviews.length > 0 && !popularFailed && (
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
                                <AlbumTracklist
                                    key={listenTargetId}
                                    tracks={albumTracks}
                                    currentTrackId={listenTargetId}
                                    cover={album.data?.imageUrl}
                                    heading={tracklistHeading}
                                    collapsible
                                    className="min-w-0"
                                />
                            )}
                            <section aria-labelledby="info-heading">
                                <h2 id="info-heading" className="mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">정보</h2>
                                <InfoGrid
                                    single
                                    className={showTracklist ? '' : 'md:grid-cols-2 md:gap-x-12'}
                                    items={[
                                        { label: '앨범', value: albumLink && songInfo.collectionName ? <Link to={albumLink} className="mb-hit rounded underline decoration-mb-border underline-offset-4 hover:decoration-current">{songInfo.collectionName}</Link> : songInfo.collectionName },
                                        { label: '트랙', value: currentTrack?.trackNumber ? `${currentTrack.trackNumber}번` : null },
                                        { label: '아티스트', value: songInfo.artistName },
                                        { label: '발매 연도', value: formatYear(songInfo.releaseDate) },
                                        { label: '장르', value: genreLabel(songInfo.primaryGenreName) },
                                        { label: '재생 시간', value: formatDuration(songInfo.durationMs) },
                                        { label: '출처', value: 'iTunes' },
                                    ]}
                                />
                                <div className="mt-5 flex flex-col items-start gap-1">
                                    <ListenLinks appleMusicUrl={songInfo.storeUrl} artist={songInfo.artistName} title={songInfo.trackName} />
                                    {/* 수록곡 목록이 있으면 출처는 그 아래에 있음 */}
                                    {previewUrl && !(showTracklist && albumQueue.length > 0) && <PreviewCredit />}
                                </div>
                            </section>
                        </div>

                        <LinkedVideo artist={songInfo.artistName} title={songInfo.trackName} videoId={videoId} onFound={setVideoId} />

                        <RelatedLists key={resolvedSongId || 'none'} url={resolvedSongId ? `/api/songs/${resolvedSongId}/lists?size=3` : null} heading="이 곡이 담긴 리스트" className="mt-12 md:mt-14" />
                        <SongPostsCard songId={resolvedSongId} song={songInfo} className="mt-12 md:mt-14" />
                    </div>
                ) : (
                    // 리뷰가 적거나 불러오는 중이어도 본문 시작까지 스크롤할 수 있는 최소 높이
                    <div key="reviews" className="mb-tab-panel mt-8 grid min-h-[calc(100dvh-4rem)] grid-cols-1 gap-x-10 gap-y-6 md:mt-10 lg:grid-cols-[minmax(0,1fr)_320px]">
                        <div className="min-w-0">
                            <SectionHeader {...reviewsHeader} action={<CloseReviewsButton label="곡 정보 보기" onClick={closeReviews} />} />
                            <RatingDistributionCard
                                className="mb-6 lg:hidden"
                                summary={summaryData}
                                failed={summaryFailed}
                                onRetry={retrySummary}
                                selectedRating={ratingFilter}
                                onSelectRating={setRatingFilter}
                            >
                                {belowLg && <MyRating density="compact" {...myRatingProps} />}
                            </RatingDistributionCard>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <SegmentedControl
                                    label="리뷰 정렬"
                                    value={reviewSort}
                                    onChange={setReviewSort}
                                    items={SORT_ITEMS}
                                />
                                <RatingFilterChip rating={ratingFilter} onClear={() => setRatingFilter(null)} />
                            </div>
                            {!noWrittenReviews && <RatingOnlyLine people={ratingOnly} waiting={listLoading && !hasLoadedReviews} />}

                            <div className="mt-5">
                                <ReviewRows
                                    listRef={reviewRowsRef}
                                    myReview={showMyReview ? myReview : null}
                                    reviews={otherReviews}
                                    reviewProps={reviewProps}
                                    loading={listLoading && !hasLoadedReviews}
                                />
                                {listFailed && !hasLoadedReviews && reviewsError(reviewList.reload, undefined, showMyReview ? 'mt-4' : '')}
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
                            {listFailed && hasLoadedReviews && reviewsError(reviewList.loadMore, '리뷰를 더 불러오지 못했습니다.', 'mt-4 justify-center')}
                            {!listFailed && hasLoadedReviews && !reviewList.last && (
                                <div className="mt-6 flex justify-center">
                                    <Button variant="secondary" loading={reviewList.loading} onClick={reviewList.loadMore}>
                                        {reviewList.loading ? '불러오는 중' : '더 보기'}
                                    </Button>
                                </div>
                            )}
                        </div>

                        {/* 데스크톱 리뷰 탭 옆 칸: 별점 분포 필터와 내 평점 */}
                        <aside className="hidden space-y-4 lg:sticky lg:top-20 lg:block lg:self-start">
                            <Card>
                                <h2 className="mb-3 text-lead font-semibold">별점 분포</h2>
                                {summaryData ? (
                                    <RatingHistogram
                                        distribution={summaryData.distribution}
                                        selectedRating={ratingFilter}
                                        onSelectRating={setRatingFilter}
                                    />
                                ) : summaryFailed ? (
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
                    title={songInfo.trackName}
                    sub={songInfo.artistName}
                    cover={artworkUrl}
                    items={moreItems}
                    footer={(
                        <>
                            <ListenLinks appleMusicUrl={songInfo.storeUrl} artist={songInfo.artistName} title={songInfo.trackName} />
                            {actionError?.key === 'panel' && <ErrorNotice>{actionError.message}</ErrorNotice>}
                        </>
                    )}
                    onClose={() => setMenuAnchor(null)}
                />
            )}

            {listDialogOpen && (
                <AddToListDialog
                    type="SONG"
                    itunesId={listenTargetId}
                    target={{ title: songInfo.trackName, sub: songInfo.artistName, cover: songInfo.artworkUrl100 }}
                    onClose={() => setListDialogOpen(false)}
                />
            )}

            {listenDialogOpen && (
                <ListenDialog
                    type="SONG"
                    itunesId={listenTargetId}
                    targetTitle={songInfo.trackName}
                    onSaved={handleListenSaved}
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
                        cover: artworkUrl,
                        title: songInfo.trackName,
                        sub: [songInfo.artistName, '곡', formatYear(songInfo.releaseDate)].filter(Boolean).join(' · '),
                    }}
                    placeholder="이 곡에 대한 생각을 남겨 주세요."
                    initialRating={dialog.rating || Number(dialog.review?.rating) || 0}
                    initialHeadline={dialog.review?.headline || ''}
                    initialComment={dialog.review?.comment || ''}
                    submitLabel={dialog.mode === 'edit' && !dialog.allowListen ? '저장' : '평가 등록'}
                    withListen={dialog.mode !== 'edit' || dialog.allowListen}
                    onSubmit={(rating, comment, listen, headline) => (
                        dialog.mode === 'edit'
                            ? submitReviewEdit(dialog.review.id, rating, comment, headline, listen)
                            : submitNewReview(rating, comment, listen, headline)
                    )}
                    onClose={() => {
                        setDialog(null)
                        showPendingToast()
                    }}
                />
            )}
        </div>
    )
}
