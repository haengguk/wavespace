import { Link } from 'react-router-dom'
import { formatDate } from '../../utils/formatDate'

export default function PostRows({ posts, empty }) {
    if (posts.length === 0) {
        return empty
    }

    return (
        <ul className="space-y-3">
            {posts.map((post) => (
                <li key={post.id}>
                    <Link to={`/board/${post.id}`} className="block rounded-lg border border-mb-border/80 bg-mb-surface p-4 hover:bg-mb-surface-2">
                        <p className="truncate font-semibold leading-snug text-mb-text">{post.title}</p>
                        <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-mb-text-2">
                            <span>{formatDate(post.createdAt)}</span>
                            <span>댓글 <b className="font-semibold">{post.commentCount || 0}</b></span>
                        </p>
                    </Link>
                </li>
            ))}
        </ul>
    )
}
