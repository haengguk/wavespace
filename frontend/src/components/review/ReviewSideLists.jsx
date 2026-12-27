import { Link } from 'react-router-dom'
import { Avatar, RatingLine, SectionHeader, SubjectArt } from '../ui'
import { useApiList } from '../../hooks/useApiList'
import { coverAt } from '../../utils/coverUrl'
import { SUBJECT_KIND_LABEL, reviewSubject, reviewTargetPath } from '../../utils/reviewSubject'
import { hasReviewText } from '../../utils/reviewText'
import { authorName } from '../../utils/userName'

const SHOWN = 3
// 별점만 남긴 평가와 지금 리뷰를 거르고도 세 개를 채우도록 넉넉히 받음
const FETCHED = 20

// 글이 있는 다른 리뷰 세 개. 부가 영역이라 로딩·오류 중에는 아무것도 그리지 않음
function useOtherReviews(url, currentId) {
    const { items, state } = useApiList(url)
    return state === 'ready' ? items.filter((review) => review.id !== currentId && hasReviewText(review)).slice(0, SHOWN) : []
}

// 같은 대상의 인기 리뷰 주소. 대상 종류마다 정렬 이름이 달라 따로 지정
function othersUrlOf(target) {
    if (target.type === 'ALBUM') return `/api/albums/${target.itunesId}/reviews?hasText=true&sort=likeCount&size=${FETCHED}`
    if (target.type === 'ARTIST') {
        return `/api/artists/${encodeURIComponent(target.title)}/reviews?artistId=${target.itunesId}&sort=popular&size=${FETCHED}`
    }
    return `/api/reviews?songId=${target.songId}&hasText=true&sort=likes&size=${FETCHED}`
}

// 대상 화면의 리뷰 탭 주소. 아티스트 주소에는 ?id=가 이미 붙어 있을 수 있음
function reviewsPathOf(target) {
    const path = reviewTargetPath(target)
    return path && `${path}${path.includes('?') ? '&' : '?'}tab=reviews`
}

// 두 블록 모두 48px 그림 + 글로 행 구조를 맞춤(다른 리뷰는 작성자 얼굴, 최근 리뷰는 대상 커버)
function ReviewRow({ review, withCover }) {
    const subject = withCover ? reviewSubject(review) : null
    const hasText = Boolean(review.comment?.trim())
    return (
        <li>
            <Link to={`/reviews/${review.id}`} className="flex gap-3 rounded-xl px-2 py-3 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                {withCover
                    ? <SubjectArt shape={subject.imageShape} name={subject.title} src={coverAt(subject.cover, 200)} photo={subject.photo} size={48} />
                    : <Avatar name={authorName(review.username)} path={review.avatarPath} operator={review.operator} size={48} className="shrink-0" />}
                <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2">
                        <span className="min-w-0 truncate font-semibold text-mb-text">{withCover ? subject.title : authorName(review.username)}</span>
                        <RatingLine value={review.rating} size="sm" />
                    </span>
                    {review.headline && <span className="mt-1 line-clamp-2 text-body font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{review.headline}</span>}
                    {hasText && <span className="mt-1 line-clamp-2 text-body leading-snug text-mb-text [overflow-wrap:anywhere]">{review.comment}</span>}
                    <span className="mt-1 block text-sm text-mb-text-2">좋아요 {(review.likeCount || 0).toLocaleString()}</span>
                </span>
            </Link>
        </li>
    )
}

function Block({ title, reviews, withCover, moreTo }) {
    if (reviews.length === 0) return null
    return (
        <section className="mb-tile px-3 pb-2 pt-5">
            <SectionHeader small title={title} to={moreTo} moreLabel="모두 보기" className="!mb-1.5 px-2" />
            <ul>
                {reviews.map((review) => <ReviewRow key={review.id} review={review} withCover={withCover} />)}
            </ul>
        </section>
    )
}

// 같은 대상의 인기 리뷰와 작성자의 최근 리뷰를 회색 타일 하나씩에 담음. 지금 보는 리뷰는 제외하고 없으면 해당 타일을 숨김
export default function ReviewSideLists({ review, className = '' }) {
    const { target, author } = review
    const othersUrl = othersUrlOf(target)
    const others = useOtherReviews(othersUrl, review.id)
    const recent = useOtherReviews(author?.id ? `/api/users/${author.id}/reviews?hasText=true&size=${FETCHED}` : null, review.id)

    if (others.length === 0 && recent.length === 0) return null

    return (
        <div className={`space-y-4 ${className}`}>
            <Block
                title={`이 ${SUBJECT_KIND_LABEL[target.type] ?? '곡'}의 다른 리뷰`}
                reviews={others}
                moreTo={reviewsPathOf(target)}
            />
            <Block title={`${author?.username ? `${author.username}님` : '작성자'}의 최근 리뷰`} reviews={recent} withCover />
        </div>
    )
}
