import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, X } from 'lucide-react'
import Button from './Button'
import DialogShell from './DialogShell'
import ErrorNotice from './ErrorNotice'
import RatingInput from './RatingInput'
import RollingNumber from './RollingNumber'
import SubjectArt from './SubjectArt'
import SubmitButton from './SubmitButton'
import ListenFields from '../listens/ListenFields'
import UnsavedDialog from '../content/UnsavedDialog'
import { kick } from '../../utils/kick'
import { formatRating } from '../../utils/rating'
import { MIN_LISTEN_DATE, todayIso, validateListenDate } from '../../utils/listenDate'
import DatePickerField from './DatePickerField'

const MAX_COMMENT = 3000
const MAX_HEADLINE = 100
// 남은 글자가 이만큼 이하일 때만 카운터를 보임
const COUNTER_FROM = 300
// 등록됨 표시를 잠깐 보여 준 뒤 닫는다
const DONE_HOLD_MS = 500
const RATING_ERROR_ID = 'review-rating-error'
const PLACEHOLDERS = {
    SONG: '이 곡에 대한 생각을 남겨 주세요.',
    ALBUM: '이 앨범에 대한 생각을 남겨 주세요.',
    ARTIST: '이 아티스트에 대한 생각을 남겨 주세요.',
}

// 열 때마다 새로 마운트해 입력값을 initial 값으로 시작한다. onSubmit은 오류 문구(없으면 빈 값)를 돌려준다.
// withHeadline이면 선택 입력인 제목을 받아 onSubmit 네 번째 인자로 전달. 비우면 빈 문자열
// listenOption은 새 리뷰에서만 넘김. 있으면 "들은 날 기록"을 함께 받아 onSubmit 세 번째 인자({ listenedOn, relisten } 또는 null)로 전달.
// target({ cover, title, sub }): 상세 화면 밖에서 열 때 무엇을 평가하는지 커버와 함께 보여 주는 넓은 배치. onBack이 있으면 이전 단계로 돌아가는 단추 표시
// kind(SONG·ALBUM·ARTIST): 본문 안내 문구의 대상. placeholder를 넘기면 그 문구 우선
export default function ReviewDialog({ title, kind = 'SONG', placeholder, initialRating = 0, initialHeadline = '', initialComment = '', withHeadline = true, submitLabel = '등록', listenOption = null, target = null, onBack = null, onSubmit, onClose }) {
    const dialogRef = useRef(null)
    const holdTimerRef = useRef(null)
    const ratingRef = useRef(null)
    const commentRef = useRef(null)
    const counterRef = useRef(null)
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
    // 연 뒤 평점·제목·본문이 바뀌었을 때만 닫기 전 확인. 들은 날은 기본값이 채워져 있어 비교에서 제외
    const edited = rating !== initialRating || headline.trim() !== initialHeadline.trim() || comment.trim() !== initialComment.trim()
    const remaining = MAX_COMMENT - comment.length
    const showCounter = remaining <= COUNTER_FROM

    // 내용 높이에 맞추고, CSS 최대 높이를 넘으면 텍스트 영역 안에서 스크롤. 닫힌 대화상자는 높이를 잴 수 없어 연 직후에도 다시 맞춤
    const fitHeight = useCallback(() => {
        const field = commentRef.current
        if (!field) return
        field.style.height = 'auto'
        field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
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
    const handleKeyDown = (event) => {
        if (event.repeat) return
        const field = event.currentTarget
        const typing = event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey
        if (typing && !event.nativeEvent.isComposing && comment.length >= MAX_COMMENT && field.selectionStart === field.selectionEnd) {
            kick(counterRef.current)
        }
    }
    const handlePaste = (event) => {
        const room = MAX_COMMENT - comment.length + (event.currentTarget.selectionEnd - event.currentTarget.selectionStart)
        if (event.clipboardData.getData('text').length > room) kick(counterRef.current)
    }

    const handleFormKeyDown = (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !event.nativeEvent.isComposing && !submitting) {
            event.preventDefault()
            event.currentTarget.requestSubmit()
        }
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (rating < 0.5) {
            setError('')
            setRatingError('별점을 선택해 주세요.')
            kick(ratingRef.current)
            // 전체 화면 배치에서는 제출 단추와 평점이 멀어 초점을 평점 첫 별로 옮겨 오류 위치까지 스크롤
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

    // 넓은 배치는 점수를 별 아래 대신 "평점" 제목 옆에 두어 줄 높이 절약. 별 칸(48px) 안쪽 여백만큼 왼쪽으로 당겨 첫 별을 제목과 같은 선에 맞춤.
    // 평점 오류는 본문 칸 아래가 아니라 별 바로 아래에 두고 별 묶음과 연결
    const ratingStars = (showScore) => (
        <>
            <span ref={ratingRef} className={`inline-block ${showScore ? '' : '-ml-2'}`}>
                <RatingInput
                    value={rating}
                    onChange={changeRating}
                    showScore={showScore}
                    aria-invalid={ratingError ? true : undefined}
                    aria-describedby={ratingError ? RATING_ERROR_ID : undefined}
                />
            </span>
            <ErrorNotice id={RATING_ERROR_ID} className="mt-1">{ratingError}</ErrorNotice>
        </>
    )

    const headlineField = withHeadline && (
        <>
            <label htmlFor="review-headline" className={`${target ? '' : 'mt-4'} block text-title font-semibold`}>
                제목 <span className="font-normal text-mb-text-2">(선택)</span>
            </label>
            <input
                id="review-headline"
                value={headline}
                onChange={(event) => setHeadline(event.target.value)}
                maxLength={MAX_HEADLINE}
                placeholder="한 줄로 요약해 보세요"
                autoComplete="off"
                className="mb-textarea mt-2 block h-11 w-full !py-0 font-semibold"
            />
        </>
    )

    const commentField = (
        <>
            {headlineField}
            <label htmlFor="review-comment" className={`${target && !withHeadline ? '' : 'mt-4'} block text-title font-semibold`}>
                리뷰 <span className="font-normal text-mb-text-2">(선택)</span>
            </label>
            <textarea
                id="review-comment"
                ref={commentRef}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                aria-describedby={showCounter ? 'review-counter' : undefined}
                maxLength={MAX_COMMENT}
                placeholder={placeholder ?? PLACEHOLDERS[kind] ?? PLACEHOLDERS.SONG}
                className={`mb-textarea mt-2 block w-full resize-none overflow-y-auto ${target ? 'min-h-[220px] max-h-[min(26rem,50dvh)]' : 'min-h-[160px] max-h-[min(20rem,45dvh)]'}`}
            />

            <p className="mt-1 flex h-5 justify-end text-sm text-mb-text-2">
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
        </>
    )

    const listenField = listenOption && (
        <fieldset className="mt-1 border-t border-mb-border pt-2" disabled={submitting}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-title font-semibold text-mb-text">
                <input
                    type="checkbox"
                    checked={recordListen}
                    onChange={(event) => setRecordListen(event.target.checked)}
                    className="h-5 w-5 shrink-0 accent-mb-accent"
                />
                들은 날 기록
            </label>
            {recordListen && (
                <div className="pb-1 pl-8">
                    <ListenFields
                        idPrefix="review-listen"
                        date={listenDate}
                        onDateChange={setListenDate}
                        relisten={relisten}
                        onRelistenChange={setRelisten}
                        disabled={submitting}
                    />
                </div>
            )}
        </fieldset>
    )

    const submit = (
        <SubmitButton
            status={status}
            label={submitLabel}
            loadingLabel="저장 중"
            doneLabel={submitLabel === '저장' ? '저장됨' : '등록됨'}
            className={target ? 'w-full' : ''}
        />
    )

    const iconButton = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:opacity-50'

    return (
        <>
            <DialogShell
                ref={dialogRef}
                variant={target ? 'fullscreen' : 'modal'}
                sizeClass={target ? 'w-[min(800px,calc(100%-32px))]' : 'w-[min(520px,calc(100%-32px))]'}
                preventClose={status === 'loading'}
                onRequestClose={askClose}
                onClose={onClose}
                aria-labelledby="review-dialog-title"
            >
                {target ? (
                    <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="flex max-h-[calc(100dvh-32px)] flex-col max-md:h-full max-md:max-h-none">
                        <div className="grid shrink-0 grid-cols-[44px_minmax(0,1fr)_44px] items-center border-b border-mb-border px-2 py-1">
                            {onBack ? (
                                <button type="button" onClick={askBack} disabled={submitting} aria-label="다른 음악 고르기" className={iconButton}>
                                    <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                                </button>
                            ) : <span />}
                            <h2 id="review-dialog-title" className="text-center text-lead font-semibold">{title}</h2>
                            <button type="button" onClick={askClose} disabled={submitting} aria-label="닫기" className={iconButton}>
                                <X className="h-5 w-5" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto p-5 md:grid md:grid-cols-[148px_minmax(0,1fr)] md:gap-6">
                            <SubjectArt
                                shape={target.shape}
                                name={target.title}
                                src={target.cover}
                                photo={target.photo}
                                size={target.shape === 'round' ? 148 : undefined}
                                className="w-full max-md:hidden"
                            />
                            <div className="min-w-0">
                                <div className="flex items-center gap-3">
                                    <SubjectArt
                                        shape={target.shape}
                                        name={target.title}
                                        src={target.cover}
                                        photo={target.photo}
                                        size={64}
                                        className="shrink-0 md:hidden"
                                    />
                                    <div className="min-w-0">
                                        <p className="truncate text-2xl font-bold leading-tight">{target.title}</p>
                                        {target.sub && <p className="mt-1 truncate text-mb-text-2">{target.sub}</p>}
                                    </div>
                                </div>

                                {/* 평점은 한 줄 전체, 들은 날·다시 들음은 전체 화면이 아닌 768px부터 두 칸. 대화상자 본문 폭(약 510px)에서 세 칸은 날짜 칸이 잘려 쓰지 않음 */}
                                <div className="mt-4 grid grid-cols-1 items-start gap-y-3 md:grid-cols-2 md:gap-x-5">
                                    <div className="md:col-span-2">
                                        <div className="mb-1 flex items-baseline justify-between gap-3">
                                            <p className="text-title font-semibold">별점</p>
                                            <p aria-hidden="true" className="text-sm tabular-nums text-mb-text-2">{rating > 0 ? `${formatRating(rating)} / 5` : ''}</p>
                                        </div>
                                        {ratingStars(false)}
                                    </div>
                                    {listenOption && (
                                        <>
                                            <div className="min-w-0">
                                                <label className="mb-1 flex min-h-11 cursor-pointer items-center gap-2 text-title font-semibold">
                                                    <input
                                                        type="checkbox"
                                                        checked={recordListen}
                                                        disabled={submitting}
                                                        onChange={(event) => setRecordListen(event.target.checked)}
                                                        className="h-5 w-5 shrink-0 accent-mb-accent"
                                                    />
                                                    들은 날 기록
                                                </label>
                                                <DatePickerField
                                                    id="review-listen-date"
                                                    aria-label="들은 날"
                                                    value={listenDate}
                                                    onChange={setListenDate}
                                                    min={MIN_LISTEN_DATE}
                                                    max={todayIso()}
                                                    disabled={!recordListen || submitting}
                                                    className="w-full"
                                                />
                                            </div>
                                            {/* 제목 줄 없이 날짜 칸과 같은 높이에 세로 가운데 */}
                                            <div className="min-w-0 md:self-end">
                                                <label className={`flex min-h-11 items-center gap-2 text-body ${recordListen ? 'cursor-pointer text-mb-text' : 'text-mb-text-2'}`}>
                                                    <input
                                                        type="checkbox"
                                                        checked={relisten}
                                                        disabled={!recordListen || submitting}
                                                        onChange={(event) => setRelisten(event.target.checked)}
                                                        className="h-5 w-5 shrink-0 accent-mb-accent"
                                                    />
                                                    다시 들음
                                                </label>
                                            </div>
                                        </>
                                    )}
                                </div>

                                <div className="mt-4">{commentField}</div>
                                <ErrorNotice className="mt-1">{error}</ErrorNotice>
                            </div>
                        </div>

                        <div className="shrink-0 border-t border-mb-border bg-mb-surface px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:border-t-0 md:bg-transparent md:pb-5 md:pl-[calc(148px+2.75rem)] md:pt-0">
                            {submit}
                        </div>
                    </form>
                ) : (
                    <form onSubmit={handleSubmit} onKeyDown={handleFormKeyDown} className="max-h-[calc(100dvh-32px)] overflow-y-auto p-5">
                        <h2 id="review-dialog-title" className="text-xl font-semibold">{title}</h2>

                        <div className="mt-4">{ratingStars(true)}</div>

                        {commentField}

                        {listenField}

                        <ErrorNotice className="mt-2">{error}</ErrorNotice>

                        <div className="mt-4 flex justify-end gap-2">
                            <Button variant="secondary" disabled={submitting} onClick={askClose}>취소</Button>
                            {submit}
                        </div>
                    </form>
                )}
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
