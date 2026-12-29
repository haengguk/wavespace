import { Link } from 'react-router-dom'
import { Avatar, OperatorBadge, SubjectArt } from '../ui'
import { coverAt } from '../../utils/coverUrl'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'

const LIKE_TARGET = { REVIEW_LIKE: '리뷰', POST_LIKE: '글', LIST_LIKE: '리스트' }

function destinationOf({ type, actor, target, comment }) {
    if (type === 'FOLLOW') return `/users/${actor.id}`
    if (!target) return null
    switch (type) {
        case 'REVIEW_LIKE':
            return `/reviews/${target.id}`
        case 'REVIEW_COMMENT':
            return comment?.id ? `/reviews/${target.id}#comment-${comment.id}` : `/reviews/${target.id}`
        case 'POST_LIKE':
        case 'POST_COMMENT':
            return `/board/${target.id}`
        case 'LIST_LIKE':
        case 'LIST_COMMENT':
            return `/lists/${target.id}`
        default:
            return null
    }
}

function Strong({ children }) {
    return <span className="font-semibold text-mb-text">{children}</span>
}

function Sentence({ item }) {
    const { type, actor, target } = item
    const name = <><Strong>{actor.username}</Strong>{actor.operator && <> <OperatorBadge /> </>}</>
    if (type === 'FOLLOW') return <>{name}님이 회원님을 팔로우했습니다</>
    if (type === 'REVIEW_COMMENT') {
        return <>{name}님이 회원님의 <Strong>&lsquo;{target.title}&rsquo;</Strong> 리뷰에 댓글을 남겼습니다</>
    }
    if (type === 'POST_COMMENT' || type === 'LIST_COMMENT') {
        return <>{name}님이 <Strong>&lsquo;{target.title}&rsquo;</Strong>에 댓글을 남겼습니다</>
    }
    return <>{name}님이 <Strong>&lsquo;{target.title}&rsquo;</Strong> {LIKE_TARGET[type]}에 좋아요를 눌렀습니다</>
}

// 처음 보는 안 읽음 항목은 왼쪽 코발트 막대와 스크린리더용 "새 알림" 표기. 행 전체가 대상 링크
export default function NotificationRow({ item, now }) {
    const isNew = !item.read
    const to = destinationOf(item)
    const showCover = (item.type === 'REVIEW_LIKE' || item.type === 'REVIEW_COMMENT') && item.target

    const content = (
        <>
            <Avatar name={item.actor.username} path={item.actor.avatarPath} operator={item.actor.operator} size={40} />
            <div className="min-w-0 flex-1">
                <p className="text-body leading-snug text-mb-text-2 [overflow-wrap:anywhere]">
                    {isNew && <span className="sr-only">새 알림, </span>}
                    <Sentence item={item} />
                </p>
                {item.comment?.preview && (
                    <p className="mt-1 line-clamp-2 text-body leading-snug text-mb-text [overflow-wrap:anywhere]">{item.comment.preview}</p>
                )}
                <p className="mt-1 text-sm text-mb-text-2">
                    <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)}>{formatRelativeTime(item.createdAt, now)}</time>
                </p>
            </div>
            {showCover && (
                <SubjectArt
                    shape={item.target.targetType === 'ARTIST' ? 'round' : 'square'}
                    name={item.target.title}
                    src={coverAt(item.target.imageUrl, 200)}
                    size={48}
                />
            )}
        </>
    )

    return (
        <li className="relative">
            {isNew && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-mb-accent" />}
            {to ? (
                <Link to={to} className="flex gap-3 p-4 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">{content}</Link>
            ) : (
                <div className="flex gap-3 p-4">{content}</div>
            )}
        </li>
    )
}
