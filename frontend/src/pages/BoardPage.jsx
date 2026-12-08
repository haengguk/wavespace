import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import BoardSidebar from '../components/board/BoardSidebar'
import PostRow from '../components/board/PostRow'
import {
    SORT_ITEMS,
    SORT_STORAGE_KEY,
    readSavedSort,
    saveBoardFilter,
} from '../components/board/boardFilters'
import { BrowseLayout, Button, EmptyState, ErrorNotice, Skeleton } from '../components/ui'
import useGoWrite from '../hooks/useGoWrite'
import { logError } from '../utils/logError'
import useDocumentTitle from '../hooks/useDocumentTitle'

export default function BoardPage() {
    useDocumentTitle('커뮤니티')
    const [sort, setSort] = useState(readSavedSort)
    const [posts, setPosts] = useState([])
    const [settledSort, setSettledSort] = useState(sort)
    const [hasMore, setHasMore] = useState(true)
    const [loading, setLoading] = useState(true)
    const [replacing, setReplacing] = useState(false)
    const [error, setError] = useState(false)
    const [now] = useState(() => Date.now())
    const pageRef = useRef(0)
    const loadingRef = useRef(false)
    const hasMoreRef = useRef(true)
    const requestIdRef = useRef(0)
    const initializedKeyRef = useRef(null)
    const sentinelRef = useRef(null)
    const goWrite = useGoWrite()

    const fetchPosts = useCallback(async (sortKey, pageNum, replace = false) => {
        if (loadingRef.current) return

        const requestId = ++requestIdRef.current
        loadingRef.current = true
        setLoading(true)
        setError(false)
        try {
            const sortParam = SORT_ITEMS.find((item) => item.key === sortKey).param
            const response = await api.get(`/api/board?size=20&page=${pageNum}&sort=${sortParam}`)
            if (requestId !== requestIdRef.current) return

            const newPosts = response.data.content
            const isLast = response.data.last

            pageRef.current = pageNum
            hasMoreRef.current = !isLast
            setPosts((prev) => (replace ? newPosts : [...prev, ...newPosts]))
            if (replace) setSettledSort(sortKey)
            setHasMore(!isLast)
        } catch (fetchError) {
            if (requestId !== requestIdRef.current) return

            logError('Failed to fetch posts', fetchError)
            if (replace) setPosts([])
            hasMoreRef.current = false
            setHasMore(false)
            setError(true)
        } finally {
            if (requestId === requestIdRef.current) {
                loadingRef.current = false
                setLoading(false)
                setReplacing(false)
            }
        }
    }, [])

    useEffect(() => {
        if (initializedKeyRef.current === sort) return

        const hadInitial = initializedKeyRef.current !== null
        initializedKeyRef.current = sort
        requestIdRef.current += 1
        loadingRef.current = false
        pageRef.current = 0
        hasMoreRef.current = true
        saveBoardFilter(SORT_STORAGE_KEY, sort)
        setHasMore(true)
        // 정렬 교체 중에는 이전 목록을 흐리게 유지하고 새 목록 수신 뒤 상승 페이드로 교체
        if (hadInitial) setReplacing(true)
        fetchPosts(sort, 0, true)
    }, [sort, fetchPosts])

    useEffect(() => {
        if (loading || !hasMore) return undefined

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && hasMoreRef.current && !loadingRef.current) {
                    fetchPosts(sort, pageRef.current + 1)
                }
            },
            { rootMargin: '200px', threshold: 0 }
        )

        const sentinel = sentinelRef.current
        if (sentinel) observer.observe(sentinel)

        return () => observer.disconnect()
    }, [sort, fetchPosts, hasMore, loading])

    const handleSortChange = (next) => {
        if (next === sort) return
        // 목록이 비워지며 위치가 중간에 걸리지 않도록 새 정렬은 맨 위에서 시작
        window.scrollTo(0, 0)
        setError(false)
        setSort(next)
    }

    const retry = () => {
        hasMoreRef.current = true
        setHasMore(true)
        if (posts.length === 0) fetchPosts(sort, 0, true)
        else fetchPosts(sort, pageRef.current + 1)
    }

    const handleWrite = () => goWrite()

    return (
        <BrowseLayout
            title="커뮤니티"
            titleAction={<Button size="sm" className="lg:hidden" onClick={handleWrite}>글쓰기</Button>}
            side={<BoardSidebar sort={sort} onSortChange={handleSortChange} onWrite={handleWrite} />}
            sideLabel="정렬과 글쓰기"
            stickySide
            mainLabel="게시글 목록"
        >
            <div className="mb-results" aria-busy={replacing || undefined}>
                {posts.length > 0 && (
                    <ul key={settledSort} className="mb-rise divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                        {posts.map((post) => <PostRow key={post.id} post={post} now={now} />)}
                    </ul>
                )}

                {loading && posts.length === 0 && (
                    <div className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface" aria-busy="true">
                        {Array.from({ length: 4 }, (_, index) => (
                            <div key={index} className="flex gap-4 p-4">
                                <Skeleton width={40} height={40} circle />
                                <div className="flex-1">
                                    <Skeleton width="60%" />
                                    <Skeleton count={2} />
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {!loading && !error && posts.length === 0 && (
                    <EmptyState
                        title="아직 게시글이 없습니다"
                        description="첫 글을 남겨 이야기를 시작해 보세요."
                        actionLabel="글쓰기"
                        onAction={handleWrite}
                    />
                )}

                {error && (
                    <div className="flex items-center gap-2">
                        <ErrorNotice>게시글을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                    </div>
                )}
            </div>

            <div ref={sentinelRef} className="flex h-12 items-center text-sm text-mb-text-2" role="status">
                {loading && posts.length > 0 ? '게시글을 더 불러오는 중입니다' : ''}
            </div>
        </BrowseLayout>
    )
}
