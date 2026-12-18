import { useId } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/authState'
import { MessageSquareText } from 'lucide-react'
import { useApiData } from '../hooks/useApiData'
import { usePagedList } from '../hooks/usePagedList'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { BackButton, BrowseLayout, Button, EmptyState, ErrorNotice, FilterBar, RatingStars, SegmentedControl, Select, Skeleton, SubjectArt } from '../components/ui'
import { ROW_LINE } from '../components/ui/rowClass'
import { formatRating } from '../utils/rating'
import { SUBJECT_KIND_LABEL, reviewSubject } from '../utils/reviewSubject'

const PAGE_SIZE = 20
const SKELETON_ROWS = 6

// 값 ''은 기본값(최근 평가순·전체). 주소에는 기본이 아닌 값만 남김
const SORT_OPTIONS = [
    { value: '', label: '최근 평가순' },
    { value: 'high', label: '별점 높은 순' },
    { value: 'low', label: '별점 낮은 순' },
]
const SORT_PARAMS = { '': 'createdAt,desc', high: 'ratingHalf,desc', low: 'ratingHalf,asc' }
const TYPES = [
    { key: '', label: '전체' },
    { key: 'SONG', label: '곡' },
    { key: 'ALBUM', label: '앨범' },
    { key: 'ARTIST', label: '아티스트' },
]

const oneOf = (values, value) => (values.includes(value) ? value : '')

// 줄마다 따로인 격자라 세로선이 맞도록 날짜·커버·별점 칸은 폭을 고정. 별점 칸은 작은 별 다섯 개의 폭
const GRID = 'grid grid-cols-[2.5rem_3.25rem_minmax(0,1fr)] items-center gap-x-3 py-2.5 sm:grid-cols-[3rem_3.25rem_minmax(0,1fr)_6rem] sm:gap-x-4 md:grid-cols-[3rem_3.25rem_minmax(0,4fr)_minmax(0,5fr)_6rem] lg:gap-x-6'

const dateOf = (value) => {
    const date = value ? new Date(value) : null
    return date && !Number.isNaN(date.getTime()) ? date : null
}

// 줄 이름에 넣을 날짜. 같은 날 이어진 줄은 날짜 칸이 비어 이름으로만 알 수 있음. 올해가 아니면 연도까지
const spokenDate = (value) => {
    const date = dateOf(value)
    if (!date) return ''
    const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
    return date.toLocaleDateString('ko-KR', { year, month: 'long', day: 'numeric', weekday: 'long' })
}

// 순위의 숫자 칸처럼 줄 왼쪽 끝에 놓는 날짜. 위는 일, 아래는 요일이나 월
function DateCell({ day, sub, dateTime }) {
    return (
        <time dateTime={dateTime} className="block leading-tight tabular-nums">
            <span className="block text-lead font-semibold text-mb-text">{day}</span>
            <span className="block text-sm text-mb-text-2">{sub}</span>
        </time>
    )
}

// 두 줄에 보이고도 남는 길이. 줄의 설명으로도 읽히므로 긴 리뷰를 끝까지 읽지 않게 자름
const EXCERPT_MAX = 200
const excerptOf = (comment) => {
    const chars = Array.from(comment)
    return chars.length > EXCERPT_MAX ? `${chars.slice(0, EXCERPT_MAX).join('')}…` : comment
}

// 넓은 화면의 가운데 칸. 제목이 있으면 제목과 본문 한 줄씩, 없으면 본문 두 줄
function Excerpt({ headline, comment, headlineId, commentId }) {
    return (
        <span className="hidden min-w-0 text-sm text-mb-text-2 md:block">
            {headline && <span id={headlineId} className="block truncate font-semibold text-mb-text">{headline}</span>}
            {comment && <span id={commentId} className={`break-words ${headline ? 'line-clamp-1' : 'line-clamp-2'}`}>{excerptOf(comment)}</span>}
        </span>
    )
}

// continued: 앞줄과 같은 날이라 사이의 선을 두지 않음
function HistoryRow({ review, cell, continued = false }) {
    const subject = reviewSubject(review)
    const headline = review.headline?.trim()
    const comment = review.comment?.trim()
    const hasReview = Boolean(headline || comment)
    const kind = SUBJECT_KIND_LABEL[subject.kind] ?? '곡'
    const sub = subject.kind === 'ARTIST' ? kind : [subject.artist?.name, kind].filter(Boolean).join(' · ')
    const label = [
        `${kind} ${subject.title ?? ''}`,
        subject.artist?.name,
        spokenDate(review.createdAt),
        `${formatRating(review.rating)}점 평가`,
        hasReview && '리뷰 있음',
    ].filter(Boolean).join(', ')
    const id = useId()
    const headlineId = headline ? `${id}headline` : undefined
    const commentId = comment ? `${id}comment` : undefined
    const describedBy = [headlineId, commentId].filter(Boolean).join(' ') || undefined

    return (
        <li className={`${ROW_LINE} ${continued ? 'before:hidden' : ''}`}>
            <Link to={`/reviews/${review.id}`} aria-label={label} aria-describedby={describedBy} className={`${GRID} -mx-2 rounded-[10px] px-2 focus-visible:outline-offset-[-2px]`}>
                {cell ? <DateCell {...cell} dateTime={review.createdAt} /> : <span aria-hidden="true" />}
                <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover} photo={subject.photo} size={52} />
                <span className="min-w-0" aria-hidden="true">
                    <span className="block truncate font-semibold text-mb-text">{subject.title}</span>
                    <span className="block truncate text-sm text-mb-text-2">{sub}</span>
                    {/* 좁은 화면은 제목 폭을 지키려고 별점을 셋째 줄로 내리고, 리뷰 글은 아이콘으로만 알림 */}
                    <span className="mt-1 flex items-center gap-1.5 text-mb-text-2 md:hidden">
                        <RatingStars value={review.rating} size="sm" className="sm:hidden" />
                        {hasReview && <MessageSquareText className="h-4 w-4" />}
                    </span>
                </span>
                <Excerpt headline={headline} comment={comment} headlineId={headlineId} commentId={commentId} />
                <span className="hidden justify-end sm:flex" aria-hidden="true"><RatingStars value={review.rating} size="sm" /></span>
            </Link>
        </li>
    )
}

function RowSkeletons() {
    return (
        <div aria-hidden="true" className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: SKELETON_ROWS }, (_, index) => (
                <div key={index} className={GRID}>
                    <Skeleton width={24} height={36} />
                    <Skeleton width={52} height={52} borderRadius={6} />
                    <div className="min-w-0">
                        <Skeleton height={18} width="45%" />
                        <Skeleton height={14} width="30%" />
                    </div>
                </div>
            ))}
        </div>
    )
}

// 최근 평가순은 달마다 묶고, 같은 날의 둘째 줄부터는 날짜와 위쪽 선을 비움. 달 제목이 있으니 날짜 아래에는 요일
function monthsOf(reviews) {
    const months = []
    let previousDay = ''
    reviews.forEach((review) => {
        const date = dateOf(review.createdAt)
        const label = date ? `${date.getFullYear()}년 ${date.getMonth() + 1}월` : '날짜 없음'
        if (months.at(-1)?.label !== label) months.push({ label, rows: [] })
        const day = date?.toDateString() ?? ''
        const continued = Boolean(date) && day === previousDay
        const cell = date && !continued ? { day: date.getDate(), sub: date.toLocaleDateString('ko-KR', { weekday: 'short' }) } : null
        months.at(-1).rows.push({ review, cell, continued })
        previousDay = day
    })
    return months
}

// 별점순은 날짜가 뒤섞여 줄마다 월까지. 올해가 아니면 연도도 붙여 구분
function dateCellOf(review) {
    const date = dateOf(review.createdAt)
    if (!date) return null
    const month = date.getMonth() + 1
    const thisYear = date.getFullYear() === new Date().getFullYear()
    return { day: date.getDate(), sub: thisYear ? `${month}월` : `${String(date.getFullYear()).slice(2)}.${month}` }
}

// 회원 한 명의 평가 기록. 프로필 최근 활동의 전체 보기
export default function RatingHistoryPage() {
    const { userId } = useParams()
    const [searchParams, setSearchParams] = useSearchParams()
    const sort = oneOf(SORT_OPTIONS.map((option) => option.value), searchParams.get('sort'))
    const type = oneOf(TYPES.map((item) => item.key), searchParams.get('type'))

    const profile = useApiData(`/api/users/${userId}`)
    const query = new URLSearchParams({ sort: SORT_PARAMS[sort] })
    if (type) query.set('type', type)
    const reviews = usePagedList(`/api/users/${userId}/reviews?${query}`, PAGE_SIZE)
    const username = profile.data?.username
    const { user } = useAuth()
    const own = user?.id != null && String(user.id) === userId
    const title = own ? '내 평가 기록' : username ? `${username}님의 평가 기록` : '평가 기록'
    useDocumentTitle(title)

    const update = (key, value) => setSearchParams((previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
    }, { replace: true })

    const firstLoading = reviews.loading && reviews.items.length === 0
    const filtered = Boolean(sort || type)

    return (
        <BrowseLayout
            // 프로필의 하위 화면이라 들어온 경로와 관계없이 그 회원 프로필로 돌아감(계층 뒤로가기)
            top={<BackButton to={own ? '/profile' : `/users/${userId}`} label={own ? '내 프로필' : username ?? '프로필'} />}
            title={title}
            mainLabel="평가 목록"
            filterLabel="평가 기록 조건"
            filters={(
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
                    <SegmentedControl label="종류" items={TYPES} value={type} onChange={(value) => update('type', value)} className="sm:shrink-0" />
                    <FilterBar className="sm:flex-1">
                        <Select variant="sort" label="정렬" value={sort} options={SORT_OPTIONS} onChange={(value) => update('sort', value)} />
                    </FilterBar>
                </div>
            )}
        >
            {profile.state === 'error' && <ErrorNotice className="mb-4">회원 정보를 불러오지 못했습니다.</ErrorNotice>}

            <div aria-busy={reviews.loading || undefined}>
                {firstLoading && <RowSkeletons />}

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
                    sort === '' ? (
                        <div className="space-y-8">
                            {monthsOf(reviews.items).map((month) => (
                                <section key={month.label} aria-label={month.label}>
                                    <h2 className="mb-2 text-sm font-semibold text-mb-text-2">{month.label}</h2>
                                    <ul>{month.rows.map((row) => <HistoryRow key={row.review.id} {...row} />)}</ul>
                                </section>
                            ))}
                        </div>
                    ) : (
                        <ul>{reviews.items.map((review) => <HistoryRow key={review.id} review={review} cell={dateCellOf(review)} />)}</ul>
                    )
                )}

                {reviews.error && reviews.items.length > 0 && (
                    <ErrorNotice className="mt-3">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>
                )}
                {!reviews.last && reviews.items.length > 0 && (
                    <div className="mt-6 flex justify-center">
                        <Button variant="secondary" loading={reviews.loading} onClick={reviews.loadMore}>더 보기</Button>
                    </div>
                )}
            </div>
        </BrowseLayout>
    )
}
