import { Link } from 'react-router-dom'
import { Avatar, UserLink } from '../ui'
import CommentLink from '../content/CommentLink'
import LikeButton from '../content/LikeButton'
import { useCardLink } from '../../hooks/useCardLink'
import useLikeToggle from '../../hooks/useLikeToggle'
import AttachedSongCard from './AttachedSongCard'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { authorName } from '../../utils/userName'

const NEW_POST_MS = 24 * 60 * 60 * 1000
const HOT_POST_SCORE = 10

const BADGE_STYLES = {
    hot: 'bg-mb-accent text-white',
    new: 'bg-mb-accent-soft text-mb-accent-text',
}

function Badge({ tone, children }) {
    return (
        <span className={`shrink-0 rounded px-1.5 py-0.5 text-sm font-semibold leading-5 ${BADGE_STYLES[tone]}`}>
            {children}
        </span>
    )
}

// 목록 패널 안의 한 행. 인스타그램처럼 위에 작성자(사진·이름·시간), 그 아래 제목·본문·첨부 곡·반응.
// 타임라인 카드처럼 빈 곳을 누르면 글로, 작성자·좋아요·댓글은 각자 제 화면이나 동작으로
export default function PostRow({ post, now }) {
    const hasSong = Boolean(post.songTitle)
    const author = authorName(post.username)
    const postUrl = `/board/${post.id}`
    const openPost = useCardLink(postUrl)
    const [like, toggleLike] = useLikeToggle(`/api/board/${post.id}/like`, post.liked, post.likeCount, '좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    const createdAt = new Date(post.createdAt).getTime()
    const isNew = now - createdAt < NEW_POST_MS
    const isHot = (post.likeCount || 0) + (post.commentCount || 0) >= HOT_POST_SCORE

    return (
        <li>
            <article onClick={openPost} className="mb-card-hover p-4">
                <div className="flex items-center gap-2.5">
                    <UserLink decorative userId={post.userId} username={author} className="shrink-0 rounded-full">
                        <Avatar name={author} path={post.avatarPath} size={36} />
                    </UserLink>
                    <p className="flex min-w-0 items-baseline gap-1.5 text-sm">
                        <UserLink userId={post.userId} username={author} className="truncate font-semibold text-mb-text hover:underline">
                            {author}
                        </UserLink>
                        <time dateTime={post.createdAt} title={formatDateTime(post.createdAt)} className="shrink-0 text-mb-text-2">
                            {formatRelativeTime(post.createdAt, now)}
                        </time>
                    </p>
                </div>
                <Link to={postUrl} className="mt-3 block rounded">
                    <span className="flex items-center gap-1.5">
                        {isHot && <Badge tone="hot">인기</Badge>}
                        {isNew && <Badge tone="new">새 글</Badge>}
                        <span className="truncate text-base font-semibold leading-snug text-mb-text">{post.title}</span>
                    </span>
                    {post.content && <span className="mt-1 line-clamp-2 text-sm leading-5 text-mb-text-2">{post.content}</span>}
                </Link>
                {/* 곡 카드는 표시 전용이라 누르면 카드 클릭으로 글 상세 */}
                {hasSong && <AttachedSongCard title={post.songTitle} artist={post.songArtist} imageUrl={post.songImageUrl} className="mt-3" />}
                <div className="-ml-2 mt-2 flex items-center gap-1">
                    <LikeButton label="좋아요" count={like.count} liked={like.liked} onClick={toggleLike} />
                    <CommentLink to={`${postUrl}#comments`} count={post.commentCount} />
                </div>
            </article>
        </li>
    )
}
