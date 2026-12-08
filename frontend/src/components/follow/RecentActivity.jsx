import { Link } from 'react-router-dom'
import { ChevronRight, MessageSquareText } from 'lucide-react'
import { useCursorList } from '../../hooks/useCursorList'
import { Button, EmptyState, ErrorNotice, RatingStars, SectionHeader, Skeleton, SubjectArt } from '../ui'
import { formatRating } from '../../utils/rating'
import { reviewSubject } from '../../utils/reviewSubject'
import { PROFILE_ACTIVITY_LIST } from '../profile/profileLayout'

// 모바일 캐러셀은 최대 10개(+ 끝 '더 보기' 카드), 데스크톱(sm+)은 기존 4열 1줄 유지. 전체 목록은 평가 기록 화면에서
const DESKTOP_LIMIT = 4
const MOBILE_LIMIT = 10
const LIST_LAYOUT = PROFILE_ACTIVITY_LIST
const TILE_ITEM_CLASS = 'w-[132px] shrink-0 snap-start sm:w-auto sm:min-w-0 sm:shrink'

// 곡은 "제목, 아티스트", 앨범·아티스트는 종류를 앞에 붙여 읽음
function subjectLabel(subject) {
    if (subject.kind === 'ALBUM') return `앨범 ${subject.title}`
    if (subject.kind === 'ARTIST') return `아티스트 ${subject.title}`
    return `${subject.title ?? '곡'}${subject.sub ? `, ${subject.sub}` : ''}`
}

// 서버는 평가 활동만 내려줌
function ActivityTile({ item, desktopHidden = false }) {
    const review = item.review
    if (!review) return null
    const subject = reviewSubject(review)
    const hasComment = Boolean(review.comment?.trim())
    const label = `${subjectLabel(subject)}, ${formatRating(review.rating)}점 평가${hasComment ? ', 리뷰 있음' : ''}`

    return (
        <li className={`${TILE_ITEM_CLASS}${desktopHidden ? ' sm:hidden' : ''}`}>
            <Link to={`/reviews/${review.id}`} aria-label={label} title={subject.title} className="group block rounded">
                <div className="mb-cover-lift">
                    <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover?.replace('100x100', '300x300')} photo={subject.photo} className="w-full" />
                </div>
                <span className="mt-1.5 block truncate text-sm font-semibold leading-snug text-mb-text" aria-hidden="true">{subject.title}</span>
                <span className="block min-h-[1.25rem] truncate text-sm leading-snug text-mb-text-2" aria-hidden="true">{subject.sub ?? ''}</span>
                <span className="mt-1.5 flex h-5 items-center justify-between gap-1 text-mb-text-2" aria-hidden="true">
                    <RatingStars value={review.rating} size="compact" />
                    {hasComment && <MessageSquareText className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />}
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
                className="mb-tap mb-more flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded border border-mb-border/80 bg-mb-surface text-sm font-semibold text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-accent-text"
            >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text">
                    <ChevronRight className="mb-more-arrow h-5 w-5" aria-hidden="true" />
                </span>
                <span>더 보기</span>
            </Link>
        </li>
    )
}

// 프로필의 최근 평가. 모바일은 최대 10개 가로 캐러셀 + 끝 '더 보기', 데스크톱은 4열 한 줄.
// 제목 옆 화살표는 평가 기록 화면으로
export default function RecentActivity({ userId }) {
    const list = useCursorList(`/api/users/${userId}/activities`, MOBILE_LIMIT)
    const hasItems = list.state === 'ready' && list.items.length > 0
    const historyTo = `/users/${userId}/history`

    return (
        <section className="mt-6" aria-busy={list.state === 'loading'}>
            <SectionHeader title="최근 활동" to={hasItems ? historyTo : undefined} moreLabel="평가 기록 전체 보기" />
            {list.state === 'loading' && (
                <div className={LIST_LAYOUT}>
                    {Array.from({ length: DESKTOP_LIMIT }, (_, i) => (
                        <div key={i} className={TILE_ITEM_CLASS}>
                            <Skeleton height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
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
                        <ActivityTile key={item.activityId} item={item} desktopHidden={index >= DESKTOP_LIMIT} />
                    ))}
                    {list.hasMore && <MoreTile to={historyTo} />}
                </ul>
            )}
        </section>
    )
}
