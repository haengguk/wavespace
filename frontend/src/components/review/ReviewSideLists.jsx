import { Link } from 'react-router-dom'
import { RatingStars, SectionHeader, SubjectArt } from '../ui'
import { useApiList } from '../../hooks/useApiList'
import { SUBJECT_KIND_LABEL, reviewSubject } from '../../utils/reviewSubject'
import { authorName } from '../../utils/userName'

const SHOWN = 3
// 현재 리뷰가 목록에 섞여 있어도 세 개를 채우도록 하나 더 받음
const FETCHED = SHOWN + 1

// 제외할 리뷰를 걸러 낸 뒤 세 개. 부가 영역이라 로딩·오류 중에는 아무것도 그리지 않음
function useOtherReviews(url, currentId) {
    const { items, state } = useApiList(url)
    return state === 'ready' ? items.filter((review) => review.id !== currentId).slice(0, SHOWN) : []
}

// 같은 대상의 인기 리뷰 주소. 대상 종류마다 정렬 이름이 달라 따로 지정
function othersUrlOf(target) {
    if (target.type === 'ALBUM') return `/api/albums/${target.itunesId}/reviews?sort=likeCount&size=${FETCHED}`
    if (target.type === 'ARTIST') {
        return `/api/artists/${encodeURIComponent(target.title)}/reviews?artistId=${target.itunesId}&sort=popular&size=${FETCHED}`
    }
    return `/api/songs/${target.songId}/reviews?sort=likeCount,desc&size=${FETCHED}`
}

function ReviewRow({ review, withCover }) {
    const subject = withCover ? reviewSubject(review) : null
    const hasText = Boolean(review.comment?.trim())
    return (
        <li>
            <Link to={`/reviews/${review.id}`} className="flex gap-3 p-4 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                {withCover && <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover?.replace('100x100', '200x200')} photo={subject.photo} size={48} />}
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2">
                        <span className="min-w-0 truncate font-semibold text-mb-text">{withCover ? subject.title : authorName(review.username)}</span>
                        <RatingStars value={review.rating} size="sm" />
                    </span>
                    <span className={`mt-1 line-clamp-2 block text-body leading-snug [overflow-wrap:anywhere] ${hasText ? 'text-mb-text' : 'text-mb-text-2'}`}>
                        {hasText ? review.comment : '별점만 남긴 평가입니다'}
                    </span>
                    <span className="mt-1 block text-sm text-mb-text-2">좋아요 {review.likeCount || 0}</span>
                </span>
            </Link>
        </li>
    )
}

function Block({ title, reviews, withCover }) {
    if (reviews.length === 0) return null
    return (
        <section>
            <SectionHeader title={title} />
            <ul className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                {reviews.map((review) => <ReviewRow key={review.id} review={review} withCover={withCover} />)}
            </ul>
        </section>
    )
}

// 같은 대상의 인기 리뷰와 작성자의 최근 리뷰. 지금 보는 리뷰는 제외하고 없으면 해당 섹션을 숨김
export default function ReviewSideLists({ review, className = '' }) {
    const { target, author } = review
    const othersUrl = othersUrlOf(target)
    const others = useOtherReviews(othersUrl, review.id)
    const recent = useOtherReviews(author?.id ? `/api/users/${author.id}/reviews?size=${FETCHED}` : null, review.id)

    if (others.length === 0 && recent.length === 0) return null

    return (
        <div className={`space-y-8 ${className}`}>
            <Block title={`이 ${SUBJECT_KIND_LABEL[target.type] ?? '곡'}의 다른 리뷰`} reviews={others} />
            <Block title={`${author?.username ?? '작성자'}의 최근 리뷰`} reviews={recent} withCover />
        </div>
    )
}
