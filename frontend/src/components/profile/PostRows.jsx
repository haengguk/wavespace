import { Link } from 'react-router-dom'
import { Heart, MessageCircle, Music } from 'lucide-react'
import { formatDate } from '../../utils/formatDate'
import { ROW_LINE, ROW_LINK } from '../ui/rowClass'
import { PROFILE_FLUSH_ROWS } from './profileLayout'

// 프로필의 게시글 탭. 작성자는 모두 같아 생략하고 제목·날짜와 반응만
export default function PostRows({ posts, empty }) {
    if (posts.length === 0) {
        return empty
    }

    return (
        <ul className={PROFILE_FLUSH_ROWS}>
            {posts.map((post) => {
                const to = `/board/${post.id}`
                const likeCount = post.likeCount || 0
                const commentCount = post.commentCount || 0
                return (
                    <li key={post.id} className={`${ROW_LINE} flex items-center gap-4 py-4`}>
                        <div className="min-w-0 flex-1">
                            <Link to={to} className={`block truncate font-semibold leading-snug text-mb-text ${ROW_LINK}`}>{post.title}</Link>
                            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-mb-text-2">
                                <span className="shrink-0">{formatDate(post.createdAt)}</span>
                                {post.songTitle && (
                                    <>
                                        <span aria-hidden="true">·</span>
                                        <Music className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                        <span className="truncate">{post.songTitle}</span>
                                    </>
                                )}
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-4 text-sm tabular-nums text-mb-text-2">
                            <span className="inline-flex items-center gap-1.5">
                                <Heart className="h-4 w-4" aria-hidden="true" />
                                <span className="sr-only">좋아요</span>
                                {likeCount.toLocaleString()}
                            </span>
                            <Link
                                to={`${to}#comments`}
                                aria-label={`댓글 ${commentCount}개`}
                                className="relative z-10 inline-flex h-6 min-w-[2rem] items-center gap-1.5 rounded before:absolute before:-inset-x-2 before:-inset-y-2.5 before:content-[''] hover:text-mb-text"
                            >
                                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                {commentCount.toLocaleString()}
                            </Link>
                        </div>
                    </li>
                )
            })}
        </ul>
    )
}
