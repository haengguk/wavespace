import { Link } from 'react-router-dom'
import { MessageSquareText } from 'lucide-react'
import { useCursorList } from '../../hooks/useCursorList'
import { Button, EmptyState, ErrorNotice, RatingStars, SectionHeader, Skeleton, SubjectArt } from '../ui'
import { formatRating } from '../../utils/rating'
import { reviewSubject } from '../../utils/reviewSubject'
import { PROFILE_TILE_GRID } from '../profile/profileLayout'

// 최애와 같은 격자 한 줄. 나머지는 평가 기록 화면에서
const PAGE_SIZE = 4
const GRID = PROFILE_TILE_GRID

// 곡은 "제목, 아티스트", 앨범·아티스트는 종류를 앞에 붙여 읽음
function subjectLabel(subject) {
    if (subject.kind === 'ALBUM') return `앨범 ${subject.title}`
    if (subject.kind === 'ARTIST') return `아티스트 ${subject.title}`
    return `${subject.title ?? '곡'}${subject.sub ? `, ${subject.sub}` : ''}`
}

// 서버는 평가 활동만 내려줌
function ActivityTile({ item }) {
    const review = item.review
    if (!review) return null
    const subject = reviewSubject(review)
    const hasComment = Boolean(review.comment?.trim())
    const label = `${subjectLabel(subject)}, ${formatRating(review.rating)}점 평가${hasComment ? ', 리뷰 있음' : ''}`

    return (
        <li className="min-w-0">
            <Link to={`/reviews/${review.id}`} aria-label={label} title={subject.title} className="block rounded">
                <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover?.replace('100x100', '300x300')} photo={subject.photo} className="w-full" />
                <span className="mt-1.5 block truncate text-sm font-semibold leading-snug text-mb-text" aria-hidden="true">{subject.title}</span>
                {subject.sub && <span className="block truncate text-sm leading-snug text-mb-text-2" aria-hidden="true">{subject.sub}</span>}
                <span className="mt-1.5 flex h-5 items-center justify-between gap-1 text-mb-text-2" aria-hidden="true">
                    <RatingStars value={review.rating} size="sm" />
                    {hasComment && <MessageSquareText className="h-4 w-4 shrink-0" />}
                </span>
            </Link>
        </li>
    )
}

// 프로필의 최근 평가 4개. 표지·제목·아티스트와 별점으로 줄여 보이고, 리뷰 본문이 있으면 말풍선 아이콘 표시.
// 제목 옆 화살표는 평가 기록 화면으로
export default function RecentActivity({ userId }) {
    const list = useCursorList(`/api/users/${userId}/activities`, PAGE_SIZE)
    const hasItems = list.state === 'ready' && list.items.length > 0

    return (
        <section className="mt-6" aria-busy={list.state === 'loading'}>
            <SectionHeader title="최근 활동" to={hasItems ? `/users/${userId}/history` : undefined} moreLabel="평가 기록 전체 보기" />
            {list.state === 'loading' && (
                <div className={GRID}>
                    {Array.from({ length: 4 }, (_, i) => (
                        <Skeleton key={i} height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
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
                <ul className={GRID}>
                    {list.items.slice(0, PAGE_SIZE).map((item) => <ActivityTile key={item.activityId} item={item} />)}
                </ul>
            )}
        </section>
    )
}
