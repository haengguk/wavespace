import { useId, useRef, useState } from 'react'
import useMediaQuery, { BELOW_MD } from '../../hooks/useMediaQuery'
import { DeleteConfirm } from '../content/OwnerActions'
import { Button, ErrorNotice, RatingHistogram, RatingInput, Skeleton } from '../ui'
import { formatAverage, formatRating } from '../../utils/rating'

// 좁은 화면 타일의 높이. 불러오는 동안 같은 자리를 잡음
const NARROW_HEIGHT = 213
const OPEN_REVIEWS_LABEL = '별점별 리뷰 보기'
// 회색 타일 위의 빈 별. 헤어라인 채움에 선은 보조 글자색(타일 위 4.6:1). 필드 보더 색은 타일 위에서 3:1에 못 미침
const BRIEF_EMPTY_STAR = 'fill-mb-border text-mb-text-2'

// 평가 블록: 큰 평균 | 별점 분포 | 내 평점(바로 별점). 리뷰 쓰기 단추는 머리에 있음.
// md 미만은 타일 하나에 평균 | 낮은 분포, 그 아래 내 평점. children(최근 평가자)은 넓은 화면은 평균 아래, 좁은 화면은 타일 아래
export default function RatingSummary({
    summary,
    failed,
    onRetry,
    selectedRating = null,
    onSelectRating,
    // 좁은 화면은 막대 하나가 24px보다 좁아 별점을 고르지 않고 분포 전체가 리뷰 화면을 여는 단추.
    // 돌아올 때 초점을 되돌리도록 그 단추의 이름을 넘김
    onOpenReviews,
    myRating,
    onQuickRate,
    ratingBusy = false,
    ratingError = '',
    locked = false,
    onDelete,
    deleting = false,
    withText = false,
    signedIn = true,
    onWrite,
    writeLabel = '리뷰 쓰기',
    // 빈 상태 안내의 대상 이름(곡·앨범). 둘 다 받침이 있어 조사는 '을'
    subject = '곡',
    children,
}) {
    const narrow = useMediaQuery(BELOW_MD)
    const hasRatings = Boolean(summary) && summary.reviewCount > 0

    if (!summary) {
        return failed ? (
            <div className="flex items-center gap-2">
                <ErrorNotice>평점 정보를 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
            </div>
        ) : (
            <Skeleton height={narrow ? NARROW_HEIGHT : 150} borderRadius={narrow ? 18 : undefined} />
        )
    }

    const myRatingBlock = onQuickRate && (
        <MyRating
            // 첫 평가나 화면 폭으로 배치가 바뀌어도 별 입력과 초점이 이어지도록 모든 배치에서 같은 깊이(바깥 상자 > 안쪽 상자)와 같은 key
            key="my-rating"
            density={narrow ? 'compact' : 'default'}
            // 세 칸이 되기 전에는 분포와 내 평점 사이 가로 구분선, 세 칸이 되면 세로 구분선
            className={narrow
                ? 'mt-3 border-t border-mb-border pt-1'
                : 'border-t border-mb-border pt-8 md:col-span-2 lg:col-span-1 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0'}
            myRating={myRating}
            onQuickRate={onQuickRate}
            ratingBusy={ratingBusy}
            ratingError={ratingError}
            locked={locked}
            withText={withText}
            onDelete={onDelete}
            deleting={deleting}
            signedIn={signedIn}
        />
    )

    // 평가가 없으면(리뷰도 없음) 빈 평균·빈 분포·빈 리뷰를 따로 두지 않고 타일 하나에 왼쪽 안내 | 오른쪽 내 평점
    if (!hasRatings) {
        return (
            <div>
                <div className="mb-tile grid grid-cols-1 gap-6 p-6 md:grid-cols-[minmax(0,1fr)_280px] md:gap-10 md:p-8">
                    <div className="flex flex-col items-start">
                        <p className="text-section font-bold tracking-[-0.02em] text-mb-text">아직 평가와 리뷰가 없습니다.</p>
                        <p className="mt-1.5 text-body text-mb-text-2">이 {subject}을 들었다면 첫 평가나 리뷰를 남겨 주세요.</p>
                        {onWrite && <Button className="mt-5" onClick={onWrite}>{writeLabel}</Button>}
                    </div>
                    {onQuickRate && (
                        <MyRating
                            key="my-rating"
                            showState={false}
                            className="border-t border-mb-border pt-6 md:border-l md:border-t-0 md:pl-10 md:pt-0"
                            myRating={myRating}
                            onQuickRate={onQuickRate}
                            ratingBusy={ratingBusy}
                            ratingError={ratingError}
                            locked={locked}
                            withText={withText}
                            signedIn={signedIn}
                        />
                    )}
                </div>
            </div>
        )
    }

    const average = formatAverage(summary.averageRating)

    if (narrow) {
        return (
            <div>
                <div className="mb-tile p-[18px]">
                    <div className="grid grid-cols-[minmax(5.5rem,max-content)_minmax(0,1fr)] items-end gap-4">
                        <div>
                            <p className="text-display font-extrabold leading-none tracking-[-0.04em] text-mb-text">
                                <span className="sr-only">{`5점 만점에 ${average}점`}</span>
                                <span aria-hidden="true">{average}</span>
                            </p>
                            <p className="mt-2 text-sm font-semibold text-mb-text-2">평가 {summary.reviewCount.toLocaleString()}명</p>
                        </div>
                        <div className="relative min-w-0">
                            <RatingHistogram compact flushTop distribution={summary.distribution} />
                            {onOpenReviews && (
                                <button
                                    type="button"
                                    aria-label={OPEN_REVIEWS_LABEL}
                                    onClick={() => onOpenReviews(OPEN_REVIEWS_LABEL)}
                                    className="absolute -inset-1.5 z-20 rounded-lg transition-colors active:bg-black/5"
                                />
                            )}
                        </div>
                    </div>
                    {myRatingBlock}
                </div>
                {children}
            </div>
        )
    }

    return (
        <div>
            <div className="grid grid-cols-[minmax(150px,200px)_minmax(0,1fr)] gap-8 lg:grid-cols-[200px_minmax(0,1fr)_280px] lg:gap-10">
                <div>
                    <p className="text-avg font-bold leading-none tracking-[-0.04em] text-mb-text">{average}</p>
                    <p className="mt-2 text-sm font-semibold text-mb-text-2">5점 만점</p>
                    {children}
                </div>

                <RatingHistogram distribution={summary.distribution} selectedRating={selectedRating} onSelectRating={onSelectRating} />

                {myRatingBlock}
            </div>
        </div>
    )
}

// 내 평점: 바로 별점과 내 리뷰 삭제. 평가 블록과 리뷰 화면 옆 칸에 같이 씀
// showState: "N점으로 평가했습니다 / 아직 평가하지 않았습니다" 줄. 평가·리뷰가 모두 없는 통합 타일에서는 왼쪽 안내와 겹쳐 생략
// density: compact는 좁은 화면 타일용으로 제목 줄에 상태, 그 아래 별. inline은 제목과 별이 한 줄이고 평가한 뒤에는 제목 글자 밑에 작은 삭제.
//   둘 다 안내 문장은 낭독기에만 남기고, 키보드로 고르는 동안에만 보임
// onQuickRate는 저장하지 못하면 false를 돌려줌. 마우스·터치는 바로 저장, 키보드는 미리보기 뒤 확정
export function MyRating({ myRating, onQuickRate, ratingBusy = false, ratingError = '', locked = false, onDelete, deleting = false, withText = false, signedIn = true, showState = true, density = 'default', className = '' }) {
    const hintId = useId()
    const [confirming, setConfirming] = useState(false)
    const [draft, setDraft] = useState(null)
    // 보낸 별점. 저장이 끝나고 내 평가를 다시 받을 때까지 별이 이전 값으로 되돌아가 보이지 않게 함
    const [sent, setSent] = useState(null)
    const [lastRating, setLastRating] = useState(myRating)
    if (myRating !== lastRating) {
        setLastRating(myRating)
        if (!ratingBusy || myRating === sent) setSent(null)
    }
    // 내 평가를 처음 확인하기 전에만 비활성화. 그 뒤의 잠금은 초점이 빠지지 않도록 입력만 무시
    const [ready, setReady] = useState(!locked)
    if (!locked && !ready) setReady(true)
    const deleteRef = useRef(null)
    const canDelete = Boolean(myRating && onDelete)

    const confirmDelete = async () => {
        await onDelete?.()
        setConfirming(false)
    }

    const rate = async (rating) => {
        setSent(rating)
        if (await onQuickRate(rating) === false) setSent(null)
    }

    let hint = signedIn ? '별을 누르거나 밀면 바로 저장됩니다.' : '로그인 후 바로 평가할 수 있습니다.'
    if (draft !== null) hint = signedIn ? 'Enter로 저장하고 Esc로 취소합니다.' : 'Enter를 누르면 로그인으로 이어집니다.'

    const brief = density !== 'default'
    const inline = density === 'inline'
    const stateLine = showState && !brief
    const rating = sent ?? (myRating || 0)
    const draftText = draft !== null ? `${formatRating(draft)}점 · 저장 전` : ''
    // 내 평가를 확인하기 전에는 평가하지 않은 것으로 말하지 않음
    const briefState = rating ? `${formatRating(rating)}점` : !ready ? '' : signedIn ? '눌러서 평가' : '로그인 후 평가'

    const deleteProps = {
        disabled: deleting,
        // 별에서 이 단추로 옮기는 순간 저장이 시작되므로 초점이 빠지지 않게 비활성화 대신 표시만
        'aria-disabled': ratingBusy || locked || undefined,
        onClick: () => { if (!ratingBusy && !locked) setConfirming(true) },
    }
    const showDelete = canDelete && !confirming
    // 확인 문구에 자리를 내준 내용. 자리는 지키고, 취소하면 서서히 돌아옴
    const covered = 'invisible opacity-0'

    return (
        // 배치가 달라도 별 입력이 새로 만들어지지 않도록 자식 순서는 모든 density에서 같음
        <div className={`${inline ? 'relative flex flex-wrap items-center justify-between gap-x-2' : ''} ${className}`}>
            {/* 삭제 확인은 제목 줄(한 줄 배치는 별까지, 넓은 배치는 점수 줄까지) 자리에 겹쳐 나타나 아래 내용이 밀리지 않음 */}
            <div className={inline ? '' : 'relative'}>
                <div className={`${inline ? 'flex flex-col items-start leading-5' : 'flex min-h-9 items-center justify-between gap-2'} ${confirming ? covered : 'transition-opacity'}`}>
                    <div className="flex items-baseline gap-2">
                        <h3 className="whitespace-nowrap text-title font-semibold text-mb-text">내 별점</h3>
                        {!inline && draft !== null && <span aria-hidden="true" className="text-sm font-semibold text-mb-text">{draftText}</span>}
                        {density === 'compact' && draft === null && !ratingBusy && (
                            <span className={`text-sm ${rating ? 'font-semibold text-mb-text' : 'text-mb-text-2'}`}>{briefState}</span>
                        )}
                        {/* 내용과 함께 새로 붙은 라이브 리전은 일부 낭독기가 읽지 않아 늘 붙여 두고 글자만 교체.
                            미리보기 안내는 점수를 옮길 때마다 되풀이되지 않도록 점수 없이 한 번만 */}
                        <span role="status" className={inline || draft !== null ? 'sr-only' : 'text-sm text-mb-text-2'}>
                            {draft !== null ? `아직 저장하지 않았습니다. ${hint}` : ratingBusy ? '저장 중' : ''}
                        </span>
                    </div>
                    {showDelete && !inline && (
                        <Button ref={deleteRef} variant="ghost" size="sm" className="-mr-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-50" {...deleteProps}>
                            삭제
                        </Button>
                    )}
                    {/* 360px에서는 별 왼쪽에 54px만 남아 제목 옆에 들어가지 않으므로 제목 밑. 두 줄을 합쳐도 별 칸 높이(44px) 안이라 평가해도 높이가 그대로 */}
                    {showDelete && inline && (
                        <button
                            ref={deleteRef}
                            type="button"
                            className="relative rounded text-sm font-medium text-mb-text-2 transition-colors before:absolute before:-inset-x-2 before:-inset-y-2.5 before:content-[''] hover:text-mb-text aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                            {...deleteProps}
                        >
                            삭제
                        </button>
                    )}
                    {/* 첫 평가를 보내고 내 평가를 다시 받을 때까지 삭제가 올 자리를 지킴. 낭독은 위 라이브 리전이 맡음 */}
                    {inline && !canDelete && (ratingBusy || sent !== null) && <span aria-hidden="true" className="text-sm text-mb-text-2">저장 중</span>}
                </div>
                {canDelete && confirming && (
                    <DeleteConfirm
                        question={withText ? '리뷰와 별점을 삭제하시겠습니까?' : '내 평가를 삭제하시겠습니까?'}
                        loading={deleting}
                        onConfirm={confirmDelete}
                        onCancel={() => setConfirming(false)}
                        returnFocusRef={deleteRef}
                        className={`mb-fade-in absolute inset-x-0 top-0 -mr-3 flex items-center justify-between gap-2 [&>:first-child]:leading-[18px] ${inline ? 'h-12' : stateLine ? 'h-14' : 'h-9'}`}
                    />
                )}
            </div>
            {stateLine && (
                <p className={`text-sm text-mb-text-2 ${confirming ? covered : 'transition-opacity'}`}>
                    {myRating ? `${formatRating(myRating)}점으로 평가했습니다.` : '아직 평가하지 않았습니다.'}
                </p>
            )}
            {/* 별 칸(48px) 안 28px 별의 여백만큼 당겨 첫 별 왼쪽 끝을 제목과 같은 세로선에, 한 줄 배치는 마지막 별 오른쪽 끝을 안쪽 여백 선에 */}
            <div className={inline ? `-mr-2.5 ${confirming ? covered : 'transition-opacity'}` : `${brief ? 'mt-1' : 'mt-2'} -ml-2.5`}>
                <RatingInput
                    value={rating}
                    size={28}
                    confirmKeys
                    commitOnBlur={signedIn}
                    disabled={locked && !ready}
                    busy={ratingBusy || deleting || locked}
                    label="바로 별점 남기기"
                    aria-describedby={hintId}
                    emptyClassName={brief ? BRIEF_EMPTY_STAR : undefined}
                    onDraftChange={setDraft}
                    onChange={rate}
                />
            </div>
            <ErrorNotice className="mt-1 w-full">{ratingError}</ErrorNotice>
            <p id={hintId} className={brief && draft === null ? 'sr-only' : `${brief ? 'mt-1' : 'mt-2'} w-full text-sm text-mb-text-2`}>{hint}</p>
        </div>
    )
}
