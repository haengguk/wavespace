import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../api/axios'
import { isCanceled } from '../../hooks/useApiData'
import { Button, Card, ErrorNotice, Skeleton } from '../ui'
import { formatDate } from '../../utils/formatDate'
import { logError } from '../../utils/logError'
import { authorName } from '../../utils/userName'

const LIMIT = 5

// 이 곡을 첨부한 커뮤니티 글. song: 글쓰기 화면에 미리 첨부할 곡(검색 결과와 같은 필드 이름)
export default function SongPostsCard({ songId, song, className = '' }) {
    const [state, setState] = useState({ status: 'loading', posts: [] })
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        if (!songId) return undefined
        const controller = new AbortController()
        api.get(`/api/songs/${songId}/posts`, { params: { size: LIMIT }, signal: controller.signal })
            .then((response) => {
                if (!controller.signal.aborted) setState({ status: 'ready', posts: response.data })
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError('이 곡 이야기를 불러오지 못했습니다.', error)
                setState({ status: 'error', posts: [] })
            })
        return () => controller.abort()
    }, [songId, retryKey])

    // 아직 저장되지 않은 곡은 첨부한 글도 없음
    const status = songId ? state.status : 'ready'
    const posts = songId ? state.posts : []

    return (
        // 제목은 다른 본문 섹션과 같은 단계로 타일 밖에
        <section aria-labelledby="song-posts-title" className={className}>
            <h2 id="song-posts-title" className="mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">이 곡을 다룬 커뮤니티 글</h2>
            <Card>

            {status === 'loading' && <Skeleton height={40} count={2} />}

            {status === 'error' && (
                <div>
                    <ErrorNotice>글을 불러오지 못했습니다.</ErrorNotice>
                    <Button
                        variant="ghost"
                        className="mt-1 px-2"
                        onClick={() => { setState({ status: 'loading', posts: [] }); setRetryKey((key) => key + 1) }}
                    >
                        다시 시도
                    </Button>
                </div>
            )}

            {status === 'ready' && posts.length > 0 && (
                <ul className="-my-2 divide-y divide-mb-border">
                    {posts.map((post) => (
                        <li key={post.id}>
                            <Link to={`/board/${post.id}`} className="-mx-2 block rounded-[10px] px-2 py-2 hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px]">
                                <span className="block truncate text-title font-semibold text-mb-text">{post.title}</span>
                                <span className="block truncate text-sm text-mb-text-2">
                                    {authorName(post.username)} · {formatDate(post.createdAt)}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            {status === 'ready' && posts.length === 0 && (
                <div>
                    <p className="text-sm text-mb-text-2">아직 이 곡을 이야기한 글이 없습니다.</p>
                    <Button to="/board/write" state={{ song }} variant="secondary" className="mt-3">
                        이 곡으로 글쓰기
                    </Button>
                </div>
            )}
            </Card>
        </section>
    )
}
