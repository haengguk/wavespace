import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { useToast } from '../../context/toastState'
import useMediaQuery from '../../hooks/useMediaQuery'
import { coverAt } from '../../utils/coverUrl'
import { logError } from '../../utils/logError'
import { songPayload } from '../../utils/musicReview'
import { deleteQuickRating, undoQuickRating } from '../../utils/quickRatingUndo'
import { rememberSkip } from '../../utils/rateSkips'
import { formatRating } from '../../utils/rating'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { quickRatedMessage, reviewSavedMessage } from '../../utils/reviewMessages'
import { hasReviewText } from '../../utils/reviewText'
import useSongPreview from '../artist/useSongPreview'
import useRatePreviews from '../onboarding/useRatePreviews'
import { Button, CoverArt, ErrorNotice, PlayButton, RatingInput, SectionHeader, Skeleton } from '../ui'
import useRateQueue from './useRateQueue'

// 리뷰를 쓸 때만 필요해 홈 진입 묶음에서 분리
const ReviewDialog = lazy(() => import('../ui/ReviewDialog'))

const cover = (song, size) => coverAt(song.imageUrl, size)

function SongRow({ song, line, strong = false, quiet = false, preview }) {
    const songPath = `/songs/${song.trackId}`
    return (
        <>
            <Link to={songPath} tabIndex={-1} aria-hidden="true" className="shrink-0">
                <CoverArt src={cover(song, 200)} alt="" size={64} />
            </Link>
            <div className="min-w-0 flex-1">
                <Link to={songPath} className="block truncate rounded font-semibold text-mb-text hover:underline">{song.title}</Link>
                <p className="truncate text-sm text-mb-text-2">{song.artist}</p>
                <p aria-hidden={quiet || undefined} className={`truncate text-sm ${strong ? 'font-semibold text-mb-text' : 'text-mb-text-2'}`}>{line}</p>
            </div>
            {preview && (
                <PlayButton
                    variant="round"
                    playing={preview.playing}
                    loaded={preview.loaded}
                    onClick={preview.toggle}
                    aria-label={preview.playing ? `${song.title} 미리듣기 일시정지` : `${song.title} 미리듣기`}
                />
            )}
        </>
    )
}

// 한 곡씩 보이는 별점 타일. 별을 누르면 바로 저장되고, 높이를 바꾸지 않은 채 오른쪽 단추로 다음 곡으로 넘어감.
// 넘기면 곡 정보만 왼쪽으로 빠지고 다음 곡이 오른쪽에서 이어 들어옴. 별과 단추는 제자리라 연달아 누를 수 있음.
// 별은 좌우로 밀어서도 고르므로 가로로 넘기는 선반에 넣지 않음(선반을 넘기려다 별점이 저장되는 일 방지)
function RateTile({ songs, userId }) {
    const toast = useToast()
    const hintId = useId()
    const nextRef = useRef(null)
    const movedRef = useRef(false)
    const pendingToastRef = useRef('')
    const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
    const [index, setIndex] = useState(0)
    // 왼쪽으로 빠지는 중인 이전 곡. 줄인 모션에서는 두지 않고 바로 바꿈
    const [leaving, setLeaving] = useState(null)
    // 곡 번호 → 이번에 남긴 내 평가
    const [reviews, setReviews] = useState({})
    const [sent, setSent] = useState(null)
    const [draft, setDraft] = useState(null)
    const [error, setError] = useState('')
    const [writing, setWriting] = useState(null)

    const song = songs[index]
    const review = reviews[song.trackId]
    const busy = sent !== null
    const last = index === songs.length - 1

    const previewUrls = useRatePreviews(songs)
    const track = useMemo(() => [{
        itunesTrackId: song.trackId,
        title: song.title,
        artist: song.artist,
        imageUrl: song.imageUrl,
        previewUrl: previewUrls[song.trackId],
    }], [song, previewUrls])
    const preview = useSongPreview(track)(track[0])

    // 마지막 곡에서는 단추가 링크로 바뀌므로 초점을 그 자리로 이음
    useEffect(() => {
        if (!movedRef.current) return
        movedRef.current = false
        nextRef.current?.querySelector('a, button')?.focus({ preventScroll: true })
    }, [index])

    const keep = (trackId, saved) => setReviews((prev) => ({ ...prev, [trackId]: saved }))

    const rate = async (rating) => {
        const body = (from) => ({ rating: from.rating, headline: from.headline || '', comment: from.comment || '' })
        setSent(rating)
        setError('')
        try {
            const { data: saved } = review
                ? await api.put(`/api/reviews/${review.id}`, body({ ...review, rating }))
                : await api.post('/api/reviews', { ...songPayload(song.raw), ...body({ rating }) })
            keep(song.trackId, saved)
            const undo = () => undoQuickRating({
                request: async () => {
                    if (review) keep(song.trackId, (await api.put(`/api/reviews/${review.id}`, body(review))).data)
                    else {
                        await deleteQuickRating(saved, 'SONG', song.trackId)
                        keep(song.trackId, undefined)
                    }
                },
                successMessage: review ? '이전 별점으로 되돌렸습니다.' : '별점 기록을 되돌렸습니다.',
                toast,
                resync: notifyReviewSaved,
                logLabel: 'Home quick rating undo failed',
            })
            toast(review ? `${formatRating(rating)}점으로 수정했습니다.` : quickRatedMessage(rating, saved.removedFromListenLater), {
                secondaryAction: { label: '되돌리기', onClick: undo },
                action: { label: hasReviewText(saved) ? '리뷰 수정' : '리뷰 쓰기', onClick: () => setWriting({ song, review: saved }) },
            })
            notifyReviewSaved()
        } catch (failure) {
            logError('Home quick rating failed', failure)
            setError(failure.response?.data?.message || '별점을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setSent(null)
        }
    }

    const next = () => {
        // 별에서 이 단추로 옮기는 순간 저장이 시작될 수 있어 끝날 때까지 기다림
        if (busy) return
        if (!review) rememberSkip(userId, song.trackId)
        movedRef.current = true
        setError('')
        if (!reduced) setLeaving({ song, preview: preview && { ...preview, playing: false } })
        setIndex(index + 1)
    }

    const submitReview = async (rating, comment, _listen, headline) => {
        try {
            const { data } = await api.put(`/api/reviews/${writing.review.id}`, { rating, headline, comment })
            keep(writing.song.trackId, data)
            const withText = hasReviewText(data)
            pendingToastRef.current = reviewSavedMessage({ edited: !withText, withText })
            notifyReviewSaved()
            return ''
        } catch (failure) {
            logError('Home review update failed', failure)
            return failure.response?.data?.message || '리뷰를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
    }

    // 저장 알림은 창의 배경막 아래에 깔리지 않도록 닫힌 뒤에 띄움
    const closeReview = () => {
        setWriting(null)
        if (pendingToastRef.current) toast(pendingToastRef.current)
        pendingToastRef.current = ''
    }

    const hint = draft === null ? '별을 누르거나 밀면 바로 저장됩니다.' : 'Enter로 저장하고 Esc로 취소합니다.'
    const line = draft !== null ? `${formatRating(draft)}점 · 저장 전` : busy ? '저장 중' : song.source

    return (
        <div className="mb-tile px-[18px] pb-3 pt-[18px] md:pb-[18px]">
            <div className="md:flex md:items-center md:gap-8">
                {/* 넘어가는 곡이 타일 가장자리에서 잘리도록 안쪽 여백까지 넓힘 */}
                <div className="relative -mx-[18px] overflow-x-clip px-[18px] md:mr-0 md:min-w-0 md:flex-1 md:pr-1">
                    <div key={song.trackId} className={`flex items-center gap-3.5 ${index > 0 ? 'mb-rate-in' : ''}`}>
                        <SongRow song={song} line={line} strong={draft !== null} quiet={draft !== null || busy} preview={preview} />
                    </div>
                    {leaving && (
                        <div
                            key={`leaving-${leaving.song.trackId}`}
                            aria-hidden="true"
                            inert
                            onAnimationEnd={(event) => { if (event.target === event.currentTarget) setLeaving(null) }}
                            className="mb-rate-out absolute inset-x-[18px] top-0 flex items-center gap-3.5 md:right-1"
                        >
                            <SongRow song={leaving.song} line={leaving.song.source} preview={leaving.preview} />
                        </div>
                    )}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between md:mt-0 md:gap-x-5">
                    {/* 별 칸(48px) 안 28px 별의 여백만큼 당겨 첫 별 왼쪽 끝을 커버와 같은 세로선에 */}
                    <div className="-ml-2.5 md:ml-0">
                        <RatingInput
                            key={song.trackId}
                            value={sent ?? Number(review?.rating ?? 0)}
                            size={28}
                            confirmKeys
                            busy={busy}
                            label={`${song.title} 별점`}
                            aria-describedby={hintId}
                            emptyClassName="fill-mb-border text-mb-text-2"
                            onDraftChange={setDraft}
                            onChange={rate}
                        />
                    </div>
                    {/* 360px에서 별 오른쪽에 62px만 남아 단추 안쪽 여백을 좁히고 이름도 세 글자로 맞춤 */}
                    <div ref={nextRef} className="-mr-2 ml-auto">
                        {last
                            ? <Button variant="ghost" size="sm" to="/songs" className="!px-2">곡 찾기</Button>
                            : (
                                <Button variant="ghost" size="sm" aria-disabled={busy || undefined} onClick={next} className={`!px-2 ${review ? '!text-mb-text' : ''}`}>
                                    {review ? '다음 곡' : '다른 곡'}
                                </Button>
                            )}
                    </div>
                </div>
            </div>
            <p id={hintId} className="sr-only">{hint}</p>
            {/* 넘긴 뒤에는 초점이 단추에 남으므로 바뀐 곡을 알림. 처음 곡은 읽지 않음 */}
            <p role="status" className="sr-only">
                {draft !== null ? `아직 저장하지 않았습니다. ${hint}` : busy ? '저장 중' : index > 0 ? `${song.title}, ${song.artist}` : ''}
            </p>
            <ErrorNotice className="mt-1">{error}</ErrorNotice>

            {writing && (
                <Suspense fallback={null}>
                    <ReviewDialog
                        title="평가 남기기"
                        submitLabel="저장"
                        placeholder="이 곡에 대한 생각을 남겨 주세요."
                        target={{ title: writing.song.title, sub: [writing.song.artist, '곡'].filter(Boolean).join(' · '), cover: cover(writing.song, 300) }}
                        initialRating={Number(writing.review.rating)}
                        initialHeadline={writing.review.headline || ''}
                        initialComment={writing.review.comment || ''}
                        onSubmit={submitReview}
                        onClose={closeReview}
                    />
                </Suspense>
            )}
        </div>
    )
}

// 홈의 별점 칸. 디깅에서 담은 곡과 고른 장르의 인기 곡 가운데 아직 평가하지 않은 곡을 최대 5곡까지 한 곡씩.
// 권할 곡이 없으면 통째로 숨김. genres는 내 정보를 받기 전이면 null
export default function HomeQuickRate({ userId, genres, popular, className = '' }) {
    const shownIds = useMemo(
        () => (popular.state === 'loading' ? null : popular.songs.map((song) => song.itunesTrackId)),
        [popular],
    )
    const { state, songs } = useRateQueue({ userId, genres, shownIds })
    if (state === 'ready' && songs.length === 0) return null
    return (
        <section className={className}>
            <SectionHeader title="한 곡씩 별점 남기기" className="!mb-1" />
            <p className="mb-4 text-sm text-mb-text-2">좋아하는 곡에 별점을 남기면 디깅에 반영합니다.</p>
            {state === 'loading'
                ? <div aria-busy="true" className="h-[146px] md:h-[100px]"><Skeleton height="100%" borderRadius={18} className="block" containerClassName="block h-full" /></div>
                : <RateTile songs={songs} userId={userId} />}
        </section>
    )
}
