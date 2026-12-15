import { useEffect, useRef, useState } from 'react'
import { SORT_ITEMS, SORT_STORAGE_KEY, readSavedSort, saveBoardFilter } from '../components/board/boardFilters'
import CommunitySidebar from '../components/community/CommunitySidebar'
import FeedPost, { FeedPostsSkeleton } from '../components/community/FeedPost'
import InlineComposer from '../components/community/InlineComposer'
import SplitToggle from '../components/community/SplitToggle'
import { Button, ErrorNotice, tabPanelProps } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery from '../hooks/useMediaQuery'
import { usePagedList } from '../hooks/usePagedList'

const PAGE_SIZE = 20
const TABS_ID = 'community-sort'
// 끝에 닿기 전에 다음 쪽을 미리 받아 스크롤이 끊기지 않게
const LOAD_AHEAD = '800px 0px'

// 커뮤니티(/community). 데스크톱은 가운데 640px 피드 | 세로 헤어라인 | 300px 오른쪽 칸, 모바일은 피드 한 열.
// 큰 머리 대신 맨 위에 붙는 정렬 알약과 글쓰기 줄로 바로 피드가 시작
export default function CommunityPage() {
    useDocumentTitle('커뮤니티')
    const isDesktop = useMediaQuery('(min-width: 1024px)', true)
    const low = useMediaQuery('(max-height: 500px)')
    // 글을 보고 돌아와도 고른 정렬 유지
    const [sort, setSort] = useState(readSavedSort)
    const [now] = useState(() => Date.now())
    const param = SORT_ITEMS.find((item) => item.key === sort).param
    const list = usePagedList(`/api/board?sort=${param}`, PAGE_SIZE)
    const sentinelRef = useRef(null)
    const loadMoreRef = useRef(list.loadMore)
    useEffect(() => {
        loadMoreRef.current = list.loadMore
    })

    const canLoadMore = !list.last && !list.loading && !list.error && list.items.length > 0
    useEffect(() => {
        const node = sentinelRef.current
        if (!node || !canLoadMore || typeof IntersectionObserver !== 'function') return undefined
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current()
        }, { rootMargin: LOAD_AHEAD })
        observer.observe(node)
        return () => observer.disconnect()
    }, [canLoadMore, list.items.length])

    const changeSort = (next) => {
        if (next === sort) return
        // 목록이 바뀌며 위치가 중간에 걸리지 않도록 새 정렬은 맨 위에서
        window.scrollTo(0, 0)
        saveBoardFilter(SORT_STORAGE_KEY, next)
        setSort(next)
    }

    // 인기순에서 새 글을 맨 위에 끼우면 순서가 틀리므로 그때는 다시 받음
    const handlePosted = (post) => {
        if (sort === 'latest' && post?.id) list.mutate((items) => [post, ...items])
        else list.reload()
    }

    const firstLoad = list.loading && list.items.length === 0

    return (
        <div className="mx-auto flex w-full max-w-[941px] justify-center">
            <section aria-labelledby="community-title" className="min-h-[calc(100dvh-4rem)] min-w-0 flex-1 lg:max-w-[640px] lg:border-r lg:border-mb-border">
                <h1 id="community-title" className="sr-only">커뮤니티</h1>
                {/* 확대하거나 가로로 든 낮은 화면(높이 500px 이하)에서는 글이 보일 자리를 남기려고 고정 해제 */}
                <div data-scroll-inset={low ? undefined : 'community-sort'} className="sticky top-16 z-20 flex justify-center border-b border-mb-border bg-white/95 py-3 backdrop-blur-sm [@media(max-height:500px)]:static">
                    <SplitToggle items={SORT_ITEMS} value={sort} onChange={changeSort} label="게시글 정렬" idBase={TABS_ID} />
                </div>

                <InlineComposer onPosted={handlePosted} />

                <div {...tabPanelProps(TABS_ID, sort)} aria-busy={list.loading || undefined}>
                    {list.items.length > 0 && (
                        <ul className="divide-y divide-mb-border border-b border-mb-border">
                            {list.items.map((post) => (
                                <FeedPost
                                    key={post.id}
                                    post={post}
                                    now={now}
                                    onUpdated={(updated) => list.mutate((items) => items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))}
                                    onRemoved={(id) => list.mutate((items) => items.filter((item) => item.id !== id))}
                                />
                            ))}
                        </ul>
                    )}
                    {list.loading && <FeedPostsSkeleton count={firstLoad ? 4 : 2} />}
                    {!list.loading && !list.error && list.items.length === 0 && (
                        <p className="px-5 py-12 text-center text-body text-mb-text-2 lg:px-6">아직 글이 없습니다. 첫 이야기를 남겨 보세요.</p>
                    )}
                    {list.error && (
                        <div className="flex items-center justify-center gap-2 px-5 py-8">
                            <ErrorNotice>글을 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={list.items.length > 0 ? list.loadMore : list.reload}>다시 시도</Button>
                        </div>
                    )}
                    <div ref={sentinelRef} aria-hidden="true" />
                </div>
            </section>

            {isDesktop && (
                <aside aria-label="커뮤니티 둘러보기" className="w-[300px] shrink-0 pl-8">
                    <div className="sticky top-16">
                        <CommunitySidebar />
                    </div>
                </aside>
            )}
        </div>
    )
}
