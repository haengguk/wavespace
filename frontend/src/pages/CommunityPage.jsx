import { useEffect, useRef, useState } from 'react'
import { SORT_ITEMS, SORT_STORAGE_KEY, readSavedSort, saveBoardFilter } from '../components/board/boardFilters'
import CommunityNotices from '../components/community/CommunityNotices'
import CommunitySidebar from '../components/community/CommunitySidebar'
import FeedPost, { FeedPostsSkeleton } from '../components/community/FeedPost'
import InlineComposer from '../components/community/InlineComposer'
import useNotices from '../components/community/useNotices'
import { Button, ErrorNotice, Tabs } from '../components/ui'
import { tabPanelProps } from '../components/ui/tabIds'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useMediaQuery from '../hooks/useMediaQuery'
import useEnterRow from '../hooks/useEnterRow'
import { usePagedList } from '../hooks/usePagedList'
import { closeRow } from '../utils/listMotion'

const PAGE_SIZE = 20
const TABS_ID = 'community'
// 끝에 닿기 전에 다음 쪽을 미리 받아 스크롤이 끊기지 않게
const LOAD_AHEAD = '800px 0px'

// 커뮤니티(/community). 제목과 밑줄 탭이 얹힌 선 하나 아래로 글쓰기 줄, 공지, 글이 이어지는 610px 열, 1024px 이상은 오른쪽에 260px 곁들이 칸.
// 768px 미만은 제목을 숨기고 탭 줄 오른쪽에 '글쓰기', 글 사이 선은 화면 끝까지
export default function CommunityPage() {
    useDocumentTitle('커뮤니티')
    const isDesktop = useMediaQuery('(min-width: 1024px)', true)
    // 글을 보고 돌아와도 고른 정렬 유지
    const [sort, setSort] = useState(readSavedSort)
    const [now] = useState(() => Date.now())
    const param = SORT_ITEMS.find((item) => item.key === sort).param
    const list = usePagedList(`/api/board?excludeNotices=true&sort=${param}`, PAGE_SIZE)
    const { notices, loading: noticesLoading, reload: reloadNotices } = useNotices()
    const { listRef, enter } = useEnterRow()
    const { listRef: noticeListRef, enter: enterNotice } = useEnterRow()
    const sentinelRef = useRef(null)
    const loadMoreRef = useRef(list.loadMore)
    const composerRef = useRef(null)
    const writeRef = useRef(null)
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

    // 공지는 정렬과 상관없이 맨 위 공지 줄에만 나타남
    const showNotice = (id) => {
        enterNotice(id)
        reloadNotices()
    }

    // 피드에서 접힌 뒤 맨 위 공지에 나타남
    const moveToNotices = async (id) => {
        await closeRow(listRef.current?.querySelector(`[data-row="${id}"]`))
        list.mutate((items) => items.filter((item) => item.id !== id))
        showNotice(id)
    }

    // 인기순에서 새 글을 맨 위에 끼우면 순서가 틀리므로 그때는 다시 받음
    const handlePosted = (post) => {
        if (post?.notice) {
            showNotice(post.id)
        } else if (sort === 'latest' && post?.id) {
            enter(post.id)
            list.mutate((items) => [post, ...items])
        } else {
            list.reload()
        }
    }

    // 글이 먼저 보였다가 공지에 밀려 내려가지 않도록 처음에는 둘 다 받은 뒤 표시
    const firstLoad = noticesLoading || (list.loading && list.items.length === 0)

    return (
        <div className="mx-auto max-w-[658px] px-5 pb-8 md:px-6 md:pb-16 lg:grid lg:max-w-[974px] lg:grid-cols-[minmax(0,610px)_260px] lg:justify-between">
            <section aria-labelledby="community-title" className="min-w-0">
                <div className="-mx-5 flex items-end justify-between gap-3 border-b border-mb-border px-5 pt-2 md:mx-0 md:px-0 md:pt-5">
                    <div className="-mb-px flex items-end gap-5">
                        <h1 id="community-title" className="sr-only md:not-sr-only md:!pb-2.5 md:text-headline-sm md:font-extrabold md:leading-[1.3] md:tracking-[-0.03em] md:text-mb-text">커뮤니티</h1>
                        <Tabs tight label="게시글 정렬" idBase={TABS_ID} items={SORT_ITEMS} value={sort} onChange={changeSort} />
                    </div>
                    {/* 비어 있는 작성칸이 초점을 잃고 접혔다가 다시 펼쳐지지 않도록 누르는 동안 초점 유지 */}
                    <Button
                        ref={writeRef}
                        size="sm"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => composerRef.current?.open()}
                        className="mb-1.5 px-4 md:hidden"
                    >
                        글쓰기
                    </Button>
                </div>
                <InlineComposer ref={composerRef} onPosted={handlePosted} onClosed={() => writeRef.current?.focus({ preventScroll: true })} />
                <CommunityNotices notices={notices} listRef={noticeListRef} />

                <div {...tabPanelProps(TABS_ID, sort)} aria-busy={list.loading || noticesLoading || undefined} className="-mx-5 md:mx-0">
                    {!noticesLoading && list.items.length > 0 && (
                        <ul ref={listRef} className="divide-y divide-mb-border">
                            {list.items.map((post) => (
                                <FeedPost
                                    key={post.id}
                                    post={post}
                                    now={now}
                                    onUpdated={(updated) => list.mutate((items) => items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)))}
                                    onRemoved={(id) => list.mutate((items) => items.filter((item) => item.id !== id))}
                                    onNoticed={moveToNotices}
                                />
                            ))}
                        </ul>
                    )}
                    {(firstLoad || list.loading) && <FeedPostsSkeleton count={firstLoad ? 4 : 2} className={firstLoad ? '' : 'border-t border-mb-border'} />}
                    {!firstLoad && !list.loading && !list.error && list.items.length === 0 && (
                        <p className="py-12 text-center text-body text-mb-text-2">아직 글이 없습니다. 첫 이야기를 남겨 보세요.</p>
                    )}
                    {list.error && (
                        <div className="flex items-center justify-center gap-2 py-8">
                            <ErrorNotice>글을 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={list.items.length > 0 ? list.loadMore : list.reload}>다시 시도</Button>
                        </div>
                    )}
                    <div ref={sentinelRef} aria-hidden="true" />
                </div>
            </section>

            {isDesktop && (
                <aside aria-label="커뮤니티 둘러보기" className="sticky top-20 self-start pt-4">
                    <CommunitySidebar />
                </aside>
            )}
        </div>
    )
}
