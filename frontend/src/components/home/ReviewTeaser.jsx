import { Link } from 'react-router-dom'
import { Avatar, RatingStars, SubjectArt } from '../ui'
import { reviewSubject } from '../../utils/reviewSubject'
import { authorName } from '../../utils/userName'

// 리뷰 하나를 대상 상세로 이어 주는 작은 카드. 카드 전체가 링크
export default function ReviewTeaser({ review }) {
    const author = authorName(review.username)
    const subject = reviewSubject(review)
    const to = subject.to
    const body = (
        <>
            <div className="flex items-center gap-3">
                <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover} photo={subject.photo} size={56} />
                <div className="min-w-0">
                    <p className="truncate font-semibold text-mb-text">{subject.title}</p>
                    <p className="truncate text-sm text-mb-text-2">{subject.sub}</p>
                </div>
            </div>
            <RatingStars value={review.rating} size="sm" className="mt-3" />
            {review.comment?.trim() && (
                <p className="mt-1 line-clamp-2 text-mb-text">{review.comment}</p>
            )}
            <div className="mt-3 flex items-center gap-2 text-sm text-mb-text-2">
                <Avatar name={author} path={review.avatarPath} size={24} />
                <span className="truncate">{author}</span>
            </div>
        </>
    )
    const className = 'mb-lift block rounded-lg border border-mb-border/80 bg-mb-surface p-4'

    return to ? <Link to={to} className={className}>{body}</Link> : <div className={className}>{body}</div>
}
