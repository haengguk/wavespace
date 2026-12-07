import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, MessageSquareText } from 'lucide-react'
import { useApiData } from '../hooks/useApiData'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { Button, Card, EmptyState, ErrorNotice, RatingStars, Select, Skeleton, SubjectArt } from '../components/ui'
import { PROFILE_CONTAINER } from '../components/profile/profileLayout'
import { formatRating } from '../utils/rating'
import { reviewSubject } from '../utils/reviewSubject'

const PAGE_SIZE = 20
const SKELETON_ROWS = 6

// 값 ''은 기본값(최근 평가순·전체). 주소에는 기본이 아닌 값만 남김
const SORT_OPTIONS = [
    { value: '', label: '최근 평가순' },
    { value: 'high', label: '별점 높은순' },
    { value: 'low', label: '별점 낮은순' },
]
const SORT_PARAMS = { '': 'createdAt,desc', high: 'ratingHalf,desc', low: 'ratingHalf,asc' }
const TYPE_OPTIONS = [
    { value: '', label: '전체' },
    { value: 'SONG', label: '곡' },
    { value: 'ALBUM', label: '앨범' },
    { value: 'ARTIST', label: '아티스트' },
]
const KIND_LABELS = { SONG: '곡', ALBUM: '앨범', ARTIST: '아티스트' }

const optionValue = (options, value) => (options.some((option) => option.value === value) ? value : '')

// 날짜 칸: 위는 일, 아래는 월. 올해가 아니면 아래 줄에 연도를 붙여 구분
function DateBox({ value }) {
    const date = value ? new Date(value) : null
    if (!date || Number.isNaN(date.getTime())) return <span className="w-12 shrink-0" aria-hidden="true" />
    const thisYear = date.getFullYear() === new Date().getFullYear()
    const month = date.getMonth() + 1
    return (
        <time
            dateTime={value}
            title={date.toLocaleDateString('ko-KR')}
            className="flex w-12 shrink-0 flex-col items-center rounded-md border border-mb-border py-1 leading-tight"
        >
            <span className="text-base font-semibold tabular-nums text-mb-text">{date.getDate()}</span>
            <span className="text-sm tabular-nums text-mb-text-2">{thisYear ? `${month}월` : `${String(date.getFullYear()).slice(2)}.${month}`}</span>
        </time>
    )
}

function HistoryRow({ review }) {
    const subject = reviewSubject(review)
    const hasComment = Boolean(review.comment?.trim())
    const kind = KIND_LABELS[subject.kind] ?? '곡'
    // 앨범·아티스트는 보조 줄에 이미 종류가 들어 있고 곡만 종류를 앞에 붙임
    const sub = subject.kind === 'SONG' ? ['곡', subject.sub].filter(Boolean).join(' · ') : subject.sub
    const label = `${kind} ${subject.title ?? ''}, ${formatRating(review.rating)}점 평가${hasComment ? ', 리뷰 있음' : ''}`

    return (
        <li>
            <Link
                to={`/reviews/${review.id}`}
                aria-label={label}
                className="mb-press flex items-center gap-3 px-3 py-2.5 hover:bg-mb-surface-2 sm:gap-4 sm:px-4"
            >
                <DateBox value={review.createdAt} />
                <SubjectArt
                    shape={subject.imageShape}
                    name={subject.title}
                    src={subject.cover}
                    photo={subject.photo}
                    size={48}
                    className="shrink-0"
                />
                <span className="min-w-0 flex-1" aria-hidden="true">
                    <span className="block truncate text-[15px] font-semibold text-mb-text">{subject.title}</span>
                    <span className="block truncate text-sm text-mb-text-2">{sub}</span>
                    {/* 좁은 화면은 제목 폭을 지키려고 별점을 셋째 줄로 내림 */}
                    <span className="mt-1 flex items-center gap-1.5 text-mb-text-2 sm:hidden">
                        <RatingStars value={review.rating} size="sm" />
                        {hasComment && <MessageSquareText className="h-4 w-4" />}
                    </span>
                </span>
                <span className="hidden shrink-0 items-center gap-2 text-mb-text-2 sm:flex" aria-hidden="true">
                    <RatingStars value={review.rating} size="sm" />
                    {/* 리뷰 본문 유무와 상관없이 별점 열이 같은 자리에 오도록 자리 유지 */}
                    <MessageSquareText className={`h-4 w-4 ${hasComment ? '' : 'invisible'}`} />
                </span>
            </Link>
        </li>
    )
}

// 회원 한 명의 평가 기록. 프로필 최근 활동의 전체 보기
export default function RatingHistoryPage() {
    const { userId } = useParams()
    const [searchParams, setSearchParams] = useSearchParams()
    const sort = optionValue(SORT_OPTIONS, searchParams.get('sort') ?? '')
    const type = optionValue(TYPE_OPTIONS, searchParams.get('type') ?? '')

    const profile = useApiData(`/api/users/${userId}`)
    const query = new URLSearchParams({ sort: SORT_PARAMS[sort] })
    if (type) query.set('type', type)
    const reviews = usePagedList(`/api/users/${userId}/reviews?${query}`, PAGE_SIZE)
    const username = profile.data?.username
    useDocumentTitle(username ? `${username}의 평가 기록` : '평가 기록')

    const update = (key, value) => setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
    }, { replace: true })

    const firstLoading = reviews.loading && reviews.items.length === 0
    const filtered = Boolean(sort || type)

    return (
        <div className={`${PROFILE_CONTAINER} pb-16 pt-6`}>
            <Button variant="ghost" className="-ml-3" to={`/users/${userId}`}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {username ?? '프로필'}
            </Button>

            <h1 className="mt-2 text-headline font-bold leading-tight text-mb-text">
                {username ? `${username}의 평가 기록` : '평가 기록'}
            </h1>
            {profile.state === 'error' && <ErrorNotice className="mt-2">회원 정보를 불러오지 못했습니다.</ErrorNotice>}

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Select label="정렬" value={sort} options={SORT_OPTIONS} onChange={(value) => update('sort', value)} className="-ml-2" />
                <Select label="종류" value={type} options={TYPE_OPTIONS} onChange={(value) => update('type', value)} />
            </div>

            <section className="mt-3" aria-label="평가 목록" aria-busy={reviews.loading || undefined}>
                {firstLoading && (
                    <Card padded={false} className="divide-y divide-mb-border overflow-hidden" aria-hidden="true">
                        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                            <div key={index} className="flex items-center gap-3 px-3 py-2.5 sm:gap-4 sm:px-4">
                                <Skeleton width={48} height={48} borderRadius={6} />
                                <Skeleton width={48} height={48} borderRadius={4} />
                                <span className="flex-1"><Skeleton width="40%" /></span>
                            </div>
                        ))}
                    </Card>
                )}

                {reviews.error && reviews.items.length === 0 && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>평가 기록을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={reviews.reload}>다시 시도</Button>
                    </div>
                )}

                {!reviews.loading && !reviews.error && reviews.items.length === 0 && (
                    filtered
                        ? <EmptyState title="조건에 맞는 평가가 없습니다" description="정렬이나 종류를 바꿔 보세요." />
                        : <EmptyState title="아직 평가가 없습니다" description="곡·앨범·아티스트를 평가하면 여기에 쌓입니다." />
                )}

                {reviews.items.length > 0 && (
                    <Card padded={false} className="overflow-hidden">
                        <ul className="divide-y divide-mb-border">
                            {reviews.items.map((review) => <HistoryRow key={review.id} review={review} />)}
                        </ul>
                    </Card>
                )}

                {reviews.error && reviews.items.length > 0 && (
                    <ErrorNotice className="mt-3">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>
                )}
                {!reviews.last && reviews.items.length > 0 && (
                    <div className="mt-4 flex justify-center">
                        <Button variant="secondary" loading={reviews.loading} onClick={reviews.loadMore}>더 보기</Button>
                    </div>
                )}
            </section>
        </div>
    )
}
