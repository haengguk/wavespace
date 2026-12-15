import { useId, useRef, useState } from 'react'
import { DeleteConfirm } from '../content/OwnerActions'
import { Button, ErrorNotice, RatingHistogram, RatingInput, Skeleton } from '../ui'
import { formatAverage, formatRating } from '../../utils/rating'

// 평가 블록: 큰 평균 | 별점 분포 | 내 평점(바로 별점). 리뷰 쓰기 단추는 머리에 있음
export default function RatingSummary({
    summary,
    failed,
    onRetry,
    selectedRating = null,
    onSelectRating,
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
    const hasRatings = Boolean(summary) && summary.reviewCount > 0

    if (!summary) {
        return failed ? (
            <div className="flex items-center gap-2">
                <ErrorNotice>평점 정보를 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" size="sm" onClick={onRetry}>다시 시도</Button>
            </div>
        ) : (
            <Skeleton height={150} />
        )
    }

    const myRatingBlock = onQuickRate && (
        <MyRating
            // 첫 평가로 통합 타일에서 세 칸 배치로 바뀌어도 별 입력과 초점이 이어지도록 두 배치에서 같은 key
            key="my-rating"
            // 세로로 쌓이는 폭에서는 분포와 내 평점 사이 가로 구분선, 세 칸이 되면 세로 구분선
            className="border-t border-mb-border pt-8 md:col-span-2 lg:col-span-1 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0"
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
        )
    }

    return (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(150px,200px)_minmax(0,1fr)] lg:grid-cols-[200px_minmax(0,1fr)_280px] lg:gap-10">
            <div>
                <p className="text-avg font-bold leading-none tracking-[-0.04em] text-mb-text">{formatAverage(summary.averageRating)}</p>
                <p className="mt-2 text-sm font-semibold text-mb-text-2">5점 만점</p>
                {children}
            </div>

            <RatingHistogram distribution={summary.distribution} selectedRating={selectedRating} onSelectRating={onSelectRating} />

            {myRatingBlock}
        </div>
    )
}

// 내 평점: 바로 별점과 내 리뷰 삭제. 홈 탭 평가 블록과 리뷰 탭 옆 칸에 같이 씀
// showState: "N점으로 평가했습니다 / 아직 평가하지 않았습니다" 줄. 평가·리뷰가 모두 없는 통합 타일에서는 왼쪽 안내와 겹쳐 생략
// onQuickRate는 저장하지 못하면 false를 돌려줌. 마우스·터치는 바로 저장, 키보드는 미리보기 뒤 확정
export function MyRating({ myRating, onQuickRate, ratingBusy = false, ratingError = '', locked = false, onDelete, deleting = false, withText = false, signedIn = true, showState = true, className = '' }) {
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

    return (
        <div className={className}>
            <div className="flex min-h-9 items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                    <h3 className="text-title font-semibold text-mb-text">내 별점</h3>
                    {draft !== null && <span aria-hidden="true" className="text-sm font-semibold text-mb-text">{formatRating(draft)}점 · 저장 전</span>}
                    {/* 내용과 함께 새로 붙은 라이브 리전은 일부 낭독기가 읽지 않아 늘 붙여 두고 글자만 교체.
                        미리보기 안내는 점수를 옮길 때마다 되풀이되지 않도록 점수 없이 한 번만 */}
                    <span role="status" className={draft !== null ? 'sr-only' : 'text-sm text-mb-text-2'}>
                        {draft !== null ? `아직 저장하지 않았습니다. ${hint}` : ratingBusy ? '저장 중' : ''}
                    </span>
                </div>
                {canDelete && !confirming && (
                    <Button
                        ref={deleteRef}
                        variant="ghost"
                        size="sm"
                        className="-mr-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                        disabled={deleting}
                        // 별에서 이 단추로 옮기는 순간 저장이 시작되므로 초점이 빠지지 않게 비활성화 대신 표시만
                        aria-disabled={ratingBusy || locked || undefined}
                        onClick={() => { if (!ratingBusy && !locked) setConfirming(true) }}
                    >
                        삭제
                    </Button>
                )}
            </div>
            {showState && (
                <p className="text-sm text-mb-text-2">
                    {myRating ? `${formatRating(myRating)}점으로 평가했습니다.` : '아직 평가하지 않았습니다.'}
                </p>
            )}
            {/* 별 칸(48px) 안 28px 별의 왼쪽 여백만큼 당겨 첫 별 왼쪽 끝을 제목과 같은 세로선에 */}
            <div className="mt-2 -ml-2.5">
                <RatingInput
                    value={sent ?? (myRating || 0)}
                    size={28}
                    confirmKeys
                    commitOnBlur={signedIn}
                    disabled={locked && !ready}
                    busy={ratingBusy || deleting || locked}
                    label="바로 별점 남기기"
                    aria-describedby={confirming ? undefined : hintId}
                    onDraftChange={setDraft}
                    onChange={rate}
                />
            </div>
            <ErrorNotice className="mt-1">{ratingError}</ErrorNotice>
            {canDelete && confirming ? (
                <DeleteConfirm
                    itemLabel={withText ? '내 리뷰' : '내 평가'}
                    note={withText ? '별점도 함께 지워집니다.' : undefined}
                    loading={deleting}
                    onConfirm={confirmDelete}
                    onCancel={() => setConfirming(false)}
                    returnFocusRef={deleteRef}
                    className="mt-3 flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 text-sm"
                />
            ) : (
                <p id={hintId} className="mt-2 text-sm text-mb-text-2">{hint}</p>
            )}
        </div>
    )
}
