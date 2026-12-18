import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, Plus, Star, X } from 'lucide-react'
import { chipClass } from './chipClass'
import DatePickerField from './DatePickerField'
import DialogShell from './DialogShell'
import ErrorNotice from './ErrorNotice'
import RatingInput from './RatingInput'
import RollingNumber from './RollingNumber'
import SubjectArt from './SubjectArt'
import SubmitButton from './SubmitButton'
import UnsavedDialog from '../content/UnsavedDialog'
import { coverScopeStyle } from '../layout/coverHeadStore'
import { stageToneOf } from '../onboarding/stageTone'
import useCoverTone from '../../hooks/useCoverTone'
import { artistPhotoUrl } from '../../utils/commons'
import { kick } from '../../utils/kick'
import { formatRating } from '../../utils/rating'
import { listenDayLabel, MIN_LISTEN_DATE, todayIso, validateListenDate } from '../../utils/listenDate'

const MAX_COMMENT = 3000
// 피드와 리뷰 머리에 크게 실리는 글이라 두 줄 안팎으로 제한. 서버 검증과 같은 값
const MAX_HEADLINE = 40
// 남은 글자가 이만큼 이하일 때만 카운터를 보임
const COUNTER_FROM = 300
const HEADLINE_COUNTER_FROM = 10
// 등록됨 표시를 잠깐 보여 준 뒤 닫는다
const DONE_HOLD_MS = 500
const RATING_ERROR_ID = 'review-rating-error'
const PLACEHOLDERS = {
    SONG: '이 곡에 대한 생각을 남겨 주세요.',
    ALBUM: '이 앨범에 대한 생각을 남겨 주세요.',
    ARTIST: '이 아티스트에 대한 생각을 남겨 주세요.',
}

const ICON_BUTTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full disabled:opacity-50'
const ON_COVER = 'text-mb-on-cover hover:bg-mb-on-cover-hover focus-visible:outline-mb-on-cover'
// 한 면에 든 제목·본문 칸. 누르면 커서만 보이고, 키보드로 옮기면 그 칸에만 안쪽 테두리(index.css [data-pointer-focus])
const CANVAS_FIELD = 'w-full rounded-[14px] bg-transparent px-[18px] text-mb-text placeholder:text-mb-text-2 focus-visible:outline-offset-[-4px]'

// 열 때마다 새로 마운트해 입력값을 initial 값으로 시작한다. onSubmit은 오류 문구(없으면 빈 값)를 돌려준다.
// withHeadline이면 선택 입력인 제목을 받아 onSubmit 네 번째 인자로 전달. 비우면 빈 문자열
// listenOption은 새 리뷰에서만 넘김. 있으면 "들은 날 기록"을 함께 받아 onSubmit 세 번째 인자({ listenedOn, relisten } 또는 null)로 전달.
// target({ cover, photo, shape, title, sub }): 평가하는 대상. 그림에서 뽑은 색 면에 그림·제목·별점을 함께 둠. onBack이 있으면 이전 단계로 돌아가는 단추 표시
// kind(SONG·ALBUM·ARTIST): 본문 안내 문구의 대상. placeholder를 넘기면 그 문구 우선
export default function ReviewDialog({ title, kind = 'SONG', placeholder, initialRating = 0, initialHeadline = '', initialComment = '', withHeadline = true, submitLabel = '등록', listenOption = null, target, onBack = null, onSubmit, onClose }) {
    const dialogRef = useRef(null)
    const holdTimerRef = useRef(null)
    const ratingRef = useRef(null)
    const commentRef = useRef(null)
    const counterRef = useRef(null)
    const headlineCounterRef = useRef(null)
    const listenRef = useRef(null)
    const [rating, setRating] = useState(initialRating)
    const [headline, setHeadline] = useState(initialHeadline)
    const [comment, setComment] = useState(initialComment)
    const [recordListen, setRecordListen] = useState(true)
    const [listenDate, setListenDate] = useState(() => todayIso())
    const [relisten, setRelisten] = useState(Boolean(listenOption?.defaultRelisten))
    const [error, setError] = useState('')
    const [ratingError, setRatingError] = useState('')
    const [status, setStatus] = useState('idle')
    const [discardAsk, setDiscardAsk] = useState(null)
    const submitting = status !== 'idle'
    const round = target.shape === 'round'
    const { tone: coverTone } = useCoverTone(round ? artistPhotoUrl(target.photo) : target.cover)
    const tone = stageToneOf(coverTone)
    // 연 뒤 평점·제목·본문이 바뀌었을 때만 닫기 전 확인. 들은 날은 기본값이 채워져 있어 비교에서 제외
    const edited = rating !== initialRating || headline.trim() !== initialHeadline.trim() || comment.trim() !== initialComment.trim()
    const remaining = MAX_COMMENT - comment.length
    const showCounter = remaining <= COUNTER_FROM
    const headlineRemaining = MAX_HEADLINE - headline.length
    const showHeadlineCounter = headlineRemaining <= HEADLINE_COUNTER_FROM

    // 글이 칸보다 길 때만 높이를 지정해 창을 키움. 남는 높이를 채우고 모자라면 줄이는 일은 flex가 맡고, 줄어든 칸은 안에서 스크롤.
    // 닫힌 대화상자는 높이를 잴 수 없어 연 직후에도 다시 맞춤
    const fitHeight = useCallback(() => {
        const field = commentRef.current
        if (!field) return
        field.style.height = 'auto'
        if (field.scrollHeight > field.clientHeight) field.style.height = `${field.scrollHeight}px`
    }, [])

    useLayoutEffect(() => {
        fitHeight()
    }, [comment, fitHeight])

    useEffect(() => {
        // 첫 초점은 평점. 기본 초점은 머리의 닫기 단추라 바로 평가할 수 없고, 수정이면 선택된 별이어야 화살표 한 번에 기존 평점이 바뀌지 않음
        const node = dialogRef.current?.node
        ;(node?.querySelector('input[type="radio"]:checked') ?? node?.querySelector('input[type="radio"]'))?.focus()
        fitHeight()
        window.addEventListener('resize', fitHeight)
        return () => {
            window.removeEventListener('resize', fitHeight)
            clearTimeout(holdTimerRef.current)
        }
    }, [fitHeight])

    const requestClose = () => dialogRef.current?.close()

    // 사용자가 닫거나 이전 단계로 갈 때의 입구. 바뀐 내용이 있으면 확인 창을 먼저 띄움
    const askClose = () => {
        if (submitting) return
        if (edited) setDiscardAsk('close')
        else requestClose()
    }
    const askBack = () => {
        if (edited) setDiscardAsk('back')
        else onBack()
    }
    // 확인 창을 먼저 걷어 내야 리뷰 창이 닫힐 때 브라우저가 초점을 연 단추로 돌려줌(동작 줄이기면 바로 닫히므로 필요)
    const discard = () => {
        const action = discardAsk
        flushSync(() => setDiscardAsk(null))
        if (action === 'back') onBack()
        else requestClose()
    }

    // 한도에서 더 입력하려 하면 카운터를 튕겨 알린다. 조합 중인 글자와 선택 영역 교체는 제외한다.
    const kickWhenFull = (event, counter) => {
        if (event.repeat) return
        const { value, maxLength, selectionStart, selectionEnd } = event.currentTarget
        const typing = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
        if (typing && !event.nativeEvent.isComposing && value.length >= maxLength && selectionStart === selectionEnd) kick(counter.current)
    }
    const kickWhenCut = (event, counter) => {
        const { value, maxLength, selectionStart, selectionEnd } = event.currentTarget
        const room = maxLength - value.length + (selectionEnd - selectionStart)
        if (event.clipboardData.getData('text').length > room) kick(counter.current)
    }

    const handleFormKeyDown = (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && !submitting) {
            event.preventDefault()
            event.currentTarget.requestSubmit()
        }
    }

    // 켜고 끌 때 누른 단추가 사라지므로 그 자리에 새로 나온 단추로 초점을 옮김
    const changeRecordListen = (next) => {
        flushSync(() => setRecordListen(next))
        listenRef.current?.querySelector('button')?.focus()
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (rating < 0.5) {
            setError('')
            setRatingError('별점을 선택해 주세요.')
            kick(ratingRef.current)
            // 제출 단추와 별점이 멀어 초점을 첫 별로 옮겨 오류 위치까지 스크롤
            ratingRef.current?.querySelector('input[type="radio"]')?.focus()
            return
        }
        const listenInvalid = listenOption && recordListen ? validateListenDate(listenDate) : ''
        if (listenInvalid) {
            setError(listenInvalid)
            return
        }
        setStatus('loading')
        setError('')
        const listen = listenOption && recordListen ? { listenedOn: listenDate, relisten } : null
        const message = await onSubmit(rating, comment.trim(), listen, withHeadline ? headline.trim() : initialHeadline)
        if (message) {
            setError(message)
            setStatus('idle')
            return
        }
        setStatus('done')
        holdTimerRef.current = setTimeout(requestClose, DONE_HOLD_MS)
    }

    const changeRating = (next) => {
        setRating(next)
        setRatingError('')
    }

    // 점수는 별을 올리거나 미는 동안에도 같은 값으로 바뀜. 오류는 점수 자리에 두어 별이 밀리지 않고,
    // 미리보기 동안에는 다시 읽히지 않도록 지우는 대신 눈에만 감춤
    const ratingScore = (shown) => (
        <>
            {(shown > 0 || !ratingError) && (
                <p aria-hidden="true" className={`flex h-9 items-center text-mb-text-2 max-[359px]:ml-2 max-md:min-[375px]:ml-2.5 ${shown > 0 ? '' : 'text-sm max-md:hidden'}`}>
                    {shown > 0 ? (
                        // 모바일은 별 줄 오른쪽에 놓이므로 360px 화면에서도 줄이 바뀌지 않게 별과 간격을 줄임
                        <span className="mb-fade-in flex items-center gap-1 md:gap-1.5">
                            <Star className="h-4 w-4 shrink-0 fill-mb-star text-mb-star md:h-5 md:w-5" />
                            <span><span className="text-headline-sm font-bold text-mb-text"><RollingNumber value={formatRating(shown)} /></span> / 5</span>
                        </span>
                    ) : '별을 눌러 평가하세요'}
                </p>
            )}
            <ErrorNotice id={RATING_ERROR_ID} className={shown > 0 ? 'sr-only' : 'min-h-9 rounded-full bg-[var(--mb-paper)] px-3.5 py-2 max-md:ml-2'}>{ratingError}</ErrorNotice>
        </>
    )

    const art = (size, className, shadow) => (
        <SubjectArt shape={target.shape} name={target.title} src={target.cover} photo={target.photo} size={size} shadow={shadow} priority className={`${round && shadow ? shadow : ''} shrink-0 ${className}`} />
    )

    return (
        <>
            <DialogShell
                ref={dialogRef}
                variant="fullscreen"
                sizeClass="w-[min(800px,calc(100%-32px))]"
                className="overflow-hidden md:max-h-[calc(100dvh-32px)] md:rounded-[24px]"
                preventClose={status === 'loading'}
                onRequestClose={askClose}
                onClose={onClose}
                aria-labelledby="review-dialog-title"
            >
                {/* 색 면과 글쓰기 면은 한 벌만 그리고 768px부터 격자로 좌우에 놓음. 뒤로 단추는 색 면 위, 제목과 닫기는 오른쪽 칸 */}
                <form
                    onSubmit={handleSubmit}
                    onKeyDown={handleFormKeyDown}
                    style={tone.vars}
                    className="flex h-full flex-col md:grid md:h-auto md:max-h-[inherit] md:grid-cols-[292px_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)_auto]"
                >
                    {/* 모바일에서 아래 색 면과 1px 겹침. 화면 배율이 소수면 두 면 사이로 흰 바탕이 비침 */}
                    <div className="mb-cover-head -mb-px grid shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center px-2 pb-px pt-1 md:contents">
                        {onBack ? (
                            <button type="button" onClick={askBack} disabled={submitting} aria-label="다른 음악 고르기" className={`${ICON_BUTTON} ${ON_COVER} md:z-10 md:col-start-1 md:row-start-1 md:ml-5 md:mt-5 md:self-start`}>
                                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                            </button>
                        ) : <span className="md:hidden" />}
                        <h2 id="review-dialog-title" className="text-center text-lead font-semibold md:col-start-2 md:row-start-1 md:mt-4 md:self-center md:pl-6 md:text-left md:text-mb-text">{title}</h2>
                        <button type="button" onClick={askClose} disabled={submitting} aria-label="닫기" className={`${ICON_BUTTON} max-md:text-mb-on-cover max-md:hover:bg-mb-on-cover-hover max-md:focus-visible:outline-mb-on-cover md:col-start-2 md:row-start-1 md:mr-4 md:mt-4 md:justify-self-end md:text-mb-text-2 md:hover:bg-mb-surface-2 md:hover:text-mb-text`}>
                            <X className="h-5 w-5" aria-hidden="true" />
                        </button>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:contents">
                        <div
                            data-tone={tone.tone}
                            style={coverScopeStyle(tone)}
                            className={`mb-cover-head shrink-0 overflow-x-hidden px-5 pb-4 pt-2 md:col-start-1 md:row-span-3 md:row-start-1 md:my-3.5 md:ml-3.5 md:flex md:flex-col md:overflow-y-auto md:rounded-[20px] md:px-4 md:pb-5 md:[@media(max-height:500px)]:pt-3 ${onBack ? 'md:pt-14' : 'md:pt-5'}`}
                        >
                            <div className="md:my-auto">
                                <div className="flex items-center gap-3.5 md:flex-col md:gap-4 md:text-center md:[@media(max-height:500px)]:gap-2">
                                    {/* 세로 500px 이하(가로로 든 휴대폰)에서는 넓은 화면에서도 작은 그림을 써 별점까지 첫 화면에 둠 */}
                                    {art(188, 'max-md:hidden [@media(max-height:500px)]:hidden', 'mb-cover-lift-head')}
                                    {art(64, 'md:[@media(min-height:501px)]:hidden')}
                                    <div className="min-w-0 max-w-full">
                                        <p className="line-clamp-2 text-xl font-bold leading-tight [overflow-wrap:anywhere]">{target.title}</p>
                                        {target.sub && <p className="mt-1 truncate text-mb-text-2">{target.sub}</p>}
                                    </div>
                                </div>

                                {/* 별 칸(48px) 안쪽 여백만큼 왼쪽으로 당겨 모바일에서 첫 별을 그림과 같은 선에 맞춤 */}
                                <div className="mt-3 md:mt-4 md:border-t md:border-mb-border md:pt-3 md:[@media(max-height:500px)]:mt-2 md:[@media(max-height:500px)]:pt-1">
                                    <div ref={ratingRef}>
                                        <RatingInput
                                            value={rating}
                                            onChange={changeRating}
                                            renderScore={ratingScore}
                                            className="flex flex-wrap items-center gap-x-1 max-md:-ml-2 md:flex-col"
                                            aria-invalid={ratingError ? true : undefined}
                                            aria-describedby={ratingError ? RATING_ERROR_ID : undefined}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex min-h-[213px] flex-1 flex-col px-5 py-4 md:col-start-2 md:row-start-2 md:min-h-0 md:overflow-y-auto md:px-6 md:pb-1 md:pt-3">
                            <div className="flex min-h-[181px] flex-auto flex-col rounded-[18px] bg-mb-surface-2">
                                {withHeadline && (
                                    <>
                                        <label htmlFor="review-headline" className="sr-only">제목 또는 한 줄 평 (선택)</label>
                                        <div className="relative shrink-0">
                                            <input
                                                id="review-headline"
                                                value={headline}
                                                onChange={(event) => setHeadline(event.target.value)}
                                                onKeyDown={(event) => kickWhenFull(event, headlineCounterRef)}
                                                onPaste={(event) => kickWhenCut(event, headlineCounterRef)}
                                                aria-describedby={showHeadlineCounter ? 'review-headline-counter' : undefined}
                                                maxLength={MAX_HEADLINE}
                                                placeholder="제목 또는 한 줄 평 (선택)"
                                                autoComplete="off"
                                                className={`${CANVAS_FIELD} h-[52px] text-lead font-semibold ${showHeadlineCounter ? 'pr-[84px]' : ''}`}
                                            />
                                            {/* 글자 수가 다가올 때만 칸 오른쪽에 나타나 줄 높이가 바뀌지 않음 */}
                                            <span
                                                ref={headlineCounterRef}
                                                id="review-headline-counter"
                                                data-on={showHeadlineCounter || undefined}
                                                aria-hidden={!showHeadlineCounter || undefined}
                                                className="mb-counter pointer-events-none absolute right-[18px] top-4 text-sm leading-5 text-mb-text-2"
                                            >
                                                <RollingNumber value={Math.max(headlineRemaining, 0)} />자 남음
                                            </span>
                                        </div>
                                        <div className="mx-[18px] h-px shrink-0 bg-mb-border" />
                                    </>
                                )}
                                <label htmlFor="review-comment" className="sr-only">리뷰 (선택)</label>
                                <textarea
                                    id="review-comment"
                                    ref={commentRef}
                                    value={comment}
                                    onChange={(event) => setComment(event.target.value)}
                                    onKeyDown={(event) => kickWhenFull(event, counterRef)}
                                    onPaste={(event) => kickWhenCut(event, counterRef)}
                                    aria-describedby={showCounter ? 'review-counter' : undefined}
                                    maxLength={MAX_COMMENT}
                                    rows={8}
                                    placeholder={`${placeholder ?? PLACEHOLDERS[kind] ?? PLACEHOLDERS.SONG} (선택)`}
                                    className={`${CANVAS_FIELD} block min-h-[96px] flex-auto resize-none overflow-y-auto pt-3.5 text-base leading-[1.65] [&::-webkit-scrollbar-track]:bg-transparent md:max-h-[min(26rem,50dvh)] md:text-body`}
                                />
                                <p className="flex h-8 shrink-0 justify-end px-[18px] pt-1 text-sm text-mb-text-2">
                                    <span
                                        ref={counterRef}
                                        id="review-counter"
                                        data-on={showCounter || undefined}
                                        aria-hidden={!showCounter || undefined}
                                        className="mb-counter inline-block"
                                    >
                                        남은 글자 <RollingNumber value={Math.max(remaining, 0)} />자
                                    </span>
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* 저장 실패와 날짜 오류는 본문을 얼마나 내렸든 보이도록 제출 단추 바로 위 */}
                    <div className="shrink-0 border-t border-mb-border bg-mb-surface px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 md:col-start-2 md:row-start-3 md:border-t-0 md:px-6 md:pb-5">
                        <ErrorNotice className="mb-3">{error}</ErrorNotice>
                        <div className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center min-[480px]:justify-between">
                            {listenOption && (
                                <div ref={listenRef} className="flex min-w-0 items-center gap-2">
                                    {recordListen ? (
                                        <>
                                            <DatePickerField
                                                id="review-listen-date"
                                                chip
                                                text={listenDayLabel(listenDate)}
                                                aria-label="들은 날"
                                                value={listenDate}
                                                onChange={setListenDate}
                                                min={MIN_LISTEN_DATE}
                                                max={todayIso()}
                                                clearLabel="들은 날 기록 안 함"
                                                onClear={() => changeRecordListen(false)}
                                                disabled={submitting}
                                            />
                                            <button type="button" aria-pressed={relisten} disabled={submitting} onClick={() => setRelisten((on) => !on)} className={`${chipClass(relisten)} disabled:opacity-50`}>
                                                다시 들음
                                            </button>
                                        </>
                                    ) : (
                                        <button type="button" disabled={submitting} onClick={() => changeRecordListen(true)} className={`${chipClass(false)} gap-1.5 disabled:opacity-50`}>
                                            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                                            들은 날 추가
                                        </button>
                                    )}
                                </div>
                            )}
                            <SubmitButton
                                status={status}
                                label={submitLabel}
                                loadingLabel="저장 중"
                                doneLabel={submitLabel === '저장' ? '저장됨' : '등록됨'}
                                className="shrink-0 min-[480px]:ml-auto"
                            />
                        </div>
                    </div>
                </form>
            </DialogShell>
            {/* 확인 창은 리뷰 창 안이 아니라 형제로. 안에 두면 확인 창의 close·cancel 이벤트가 React 트리를 따라 리뷰 창 처리기까지 전파 */}
            {discardAsk && (
                <UnsavedDialog
                    title="작성 중인 내용을 버리시겠습니까?"
                    description="지금 닫으면 이 창에서 바꾼 별점과 리뷰가 사라집니다."
                    leaveLabel={discardAsk === 'back' ? '버리고 돌아가기' : '버리고 닫기'}
                    stayLabel="계속 쓰기"
                    onStay={() => setDiscardAsk(null)}
                    onLeave={discard}
                />
            )}
        </>
    )
}
