import { Link } from 'react-router-dom'
import { ChevronRight, MessageSquareText } from 'lucide-react'
import { useCursorList } from '../../hooks/useCursorList'
import { Button, EmptyState, ErrorNotice, RatingStars, SectionHeader, Skeleton, SubjectArt } from '../ui'
import { coverAt } from '../../utils/coverUrl'
import { formatRating } from '../../utils/rating'
import { reviewSubject } from '../../utils/reviewSubject'
import { hasReviewText } from '../../utils/reviewText'
import { PROFILE_ACTIVITY_LIST } from '../profile/profileLayout'

// 휴대폰 캐러셀은 최대 10개(+ 끝 '모두 보기' 카드), 격자는 칸 수(PROFILE_ACTIVITY_LIST)만큼 한 줄. 전체 목록은 평가 기록 화면에서
const MOBILE_LIMIT = 10
const LIST_LAYOUT = PROFILE_ACTIVITY_LIST
const TILE_ITEM_CLASS = 'w-[132px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:shrink'

// 곡은 "제목, 아티스트", 앨범은 종류를 앞에 붙여 "앨범 제목, 아티스트", 아티스트는 종류와 이름만 읽음
function subjectLabel(subject) {
    if (subject.kind === 'ARTIST') return `아티스트 ${subject.title}`
    const title = subject.kind === 'ALBUM' ? `앨범 ${subject.title}` : subject.title ?? '곡'
    return [title, subject.artist?.name].filter(Boolean).join(', ')
}

// 격자의 4열(sm)·5열(md)·4열(lg)·6열(xl)을 넘는 칸 숨김
const ALWAYS_SHOWN = 4
const SHOWN_FROM = { 4: 'sm:hidden md:list-item lg:hidden xl:list-item', 5: 'sm:hidden xl:list-item' }
const hiddenClass = (index) => (index < ALWAYS_SHOWN ? '' : SHOWN_FROM[index] ?? 'sm:hidden')

// 서버는 평가 활동만 내려줌
function ActivityTile({ item, className = '' }) {
    const review = item.review
    if (!review) return null
    const subject = reviewSubject(review)
    const hasText = hasReviewText(review)
    const label = `${subjectLabel(subject)}, ${formatRating(review.rating)}점 평가${hasText ? ', 리뷰 있음' : ''}`

    return (
        <li className={`${TILE_ITEM_CLASS} ${className}`}>
            <Link to={`/reviews/${review.id}`} aria-label={label} title={subject.title} className="group block rounded">
                <div className="mb-cover-lift">
                    <SubjectArt shape={subject.imageShape} name={subject.title} src={coverAt(subject.cover, 300)} photo={subject.photo} className="w-full" />
                </div>
                <span className="mt-1.5 block truncate text-sm font-semibold leading-snug text-mb-text" aria-hidden="true">{subject.title}</span>
                {/* 칸이 좁아 곡·앨범 모두 아티스트만. 종류는 위 label이 읽어 줌 */}
                <span className="block min-h-[1.25rem] truncate text-sm leading-snug text-mb-text-2" aria-hidden="true">{subject.artist?.name ?? subject.sub ?? ''}</span>
                <span className="mt-1.5 flex h-5 items-center justify-between gap-1 text-mb-text-2" aria-hidden="true">
                    <RatingStars value={review.rating} size="compact" />
                    {hasText && <MessageSquareText className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />}
                </span>
            </Link>
        </li>
    )
}

function MoreTile({ to }) {
    return (
        <li className={`${TILE_ITEM_CLASS} sm:hidden`}>
            <Link
                to={to}
                className="mb-tap mb-more flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-[10px] bg-mb-surface-2 text-sm font-semibold text-mb-text-2 hover:bg-mb-surface-3 hover:text-mb-accent-text"
            >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text">
                    <ChevronRight className="mb-more-arrow h-5 w-5" aria-hidden="true" />
                </span>
                <span>모두 보기</span>
            </Link>
        </li>
    )
}

// 프로필의 최근 평가. 휴대폰은 최대 10개 가로 캐러셀 + 끝 '모두 보기', sm부터 한 줄 격자.
// 제목 옆 화살표는 평가 기록 화면으로
export default function RecentActivity({ userId }) {
    const list = useCursorList(`/api/users/${userId}/activities`, MOBILE_LIMIT)
    const hasItems = list.state === 'ready' && list.items.length > 0
    const historyTo = `/users/${userId}/history`

    return (
        <section aria-label="최근 활동" aria-busy={list.state === 'loading'}>
            <SectionHeader title="최근 활동" to={hasItems ? historyTo : undefined} moreLabel="평가 기록 모두 보기" />
            {list.state === 'loading' && (
                <div className={LIST_LAYOUT}>
                    {Array.from({ length: ALWAYS_SHOWN }, (_, i) => (
                        <div key={i} className={TILE_ITEM_CLASS}>
                            <Skeleton height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />
                        </div>
                    ))}
                </div>
            )}
            {list.state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>최근 활동을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
                </div>
            )}
            {list.state === 'ready' && list.items.length === 0 && (
                <EmptyState title="아직 평가가 없습니다" description="곡·앨범·아티스트를 평가하면 여기에 쌓입니다." />
            )}
            {list.state === 'ready' && list.items.length > 0 && (
                <ul className={LIST_LAYOUT}>
                    {list.items.slice(0, MOBILE_LIMIT).map((item, index) => (
                        <ActivityTile key={item.activityId} item={item} className={hiddenClass(index)} />
                    ))}
                    {list.hasMore && <MoreTile to={historyTo} />}
                </ul>
            )}
        </section>
    )
}
