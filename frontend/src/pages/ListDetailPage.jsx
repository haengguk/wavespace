import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, Heart, Link2, ListOrdered, Lock, Music, Pencil, Share2 } from 'lucide-react'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentSection from '../components/content/CommentSection'
import CopyLinkButton from '../components/content/CopyLinkButton'
import LikeButton from '../components/content/LikeButton'
import OwnerActions from '../components/content/OwnerActions'
import ReportButton from '../components/content/ReportButton'
import { ItemGrid, ItemRows } from '../components/lists/ListItems'
import ListToolbar from '../components/lists/ListToolbar'
import OtherLists from '../components/lists/OtherLists'
import { ITEM_SORTS, ITEM_TYPES, arrangeItems, genreOptions, yearOptions } from '../components/lists/listItemUtils'
import {
    ActionList,
    Avatar,
    BackButton,
    Button,
    EmptyState,
    ErrorNotice,
    ExpandableComment,
    IconSwap,
    LikeIcon,
    Pagination,
    RollingNumber,
    Skeleton,
    SwapText,
    UserLink,
} from '../components/ui'
import { formatDate } from '../utils/formatDate'
import { logError } from '../utils/logError'
import { mediaUrl } from '../utils/media'
import useDocumentTitle from '../hooks/useDocumentTitle'

const SHELL = 'mx-auto max-w-[1200px] px-4 pb-8 md:px-6 md:pb-16'
const COLUMNS = 'grid grid-cols-1 gap-x-8 gap-y-10 lg:grid-cols-[minmax(0,1fr)_340px]'
const PAGE_SIZE = 30
const VIEWS = ['grid', 'rows']
const DEFAULTS = { sort: 'order', type: 'all', genre: 'all', year: 'all' }

// 주소의 정렬·필터 값을 검사해 모르는 값은 기본값으로 대체
function readFilters(params) {
    const sort = params.get('sort')
    const type = params.get('type')
    const year = params.get('year') || ''
    return {
        sort: ITEM_SORTS.some((item) => item.key === sort) ? sort : DEFAULTS.sort,
        type: ITEM_TYPES.some((item) => item.key === type) ? type : DEFAULTS.type,
        genre: params.get('genre') || DEFAULTS.genre,
        year: /^\d{4}s?$/.test(year) ? year : DEFAULTS.year,
    }
}

// 리스트 대표 커버 모자이크(0~4장): 곡·앨범 상세의 CoverArt와 같은 링·얕은 그림자로 통일
function ListCoverCollage({ covers }) {
    const frame = 'relative h-[148px] w-[148px] shrink-0 overflow-hidden rounded-lg bg-mb-surface-2 ring-1 ring-black/[0.08] shadow-sm sm:h-[176px] sm:w-[176px]'
    if (covers.length === 0) {
        return (
            <div aria-hidden="true" className={`${frame} flex items-center justify-center text-mb-text-2`}>
                <Music className="h-10 w-10" />
            </div>
        )
    }
    if (covers.length === 1) {
        return (
            <div className={frame}>
                <img src={covers[0]} alt="" className="h-full w-full object-cover" />
            </div>
        )
    }
    if (covers.length === 2) {
        return (
            <div aria-hidden="true" className={`${frame} grid grid-cols-2 gap-0.5 bg-mb-surface`}>
                {covers.map((src, i) => <img key={i} src={src} alt="" className="h-full w-full object-cover" />)}
            </div>
        )
    }
    if (covers.length === 3) {
        return (
            <div aria-hidden="true" className={`${frame} grid grid-cols-2 grid-rows-2 gap-0.5 bg-mb-surface`}>
                <img src={covers[0]} alt="" className="row-span-2 h-full w-full object-cover" />
                <img src={covers[1]} alt="" className="h-full w-full object-cover" />
                <img src={covers[2]} alt="" className="h-full w-full object-cover" />
            </div>
        )
    }
    return (
        <div aria-hidden="true" className={`${frame} grid grid-cols-2 grid-rows-2 gap-0.5 bg-mb-surface`}>
            {covers.slice(0, 4).map((src, i) => <img key={i} src={src} alt="" className="h-full w-full object-cover" />)}
        </div>
    )
}

// 리스트가 바뀌면 상태를 새로 시작하도록 번호를 key로 씀.
export default function ListDetailPage() {
    const { listId } = useParams()
    return <ListDetailView key={listId} listId={listId} />
}

function ListDetailView({ listId }) {
    const navigate = useNavigate()
    const location = useLocation()
    const toast = useToast()
    const { user } = useAuth()
    const [params, setParams] = useSearchParams()

    const [list, setList] = useState(null)
    const [loadError, setLoadError] = useState('')
    const [confirmDelete, setConfirmDelete] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [actionError, setActionError] = useState('')
    const [copied, setCopied] = useState(false)
    const hasListRef = useRef(false)
    const likePendingRef = useRef(false)
    const copiedTimerRef = useRef(0)
    const itemsTopRef = useRef(null)
    useDocumentTitle(list?.title || '리스트')
    useEffect(() => () => window.clearTimeout(copiedTimerRef.current), [])

    const fetchList = useCallback(async () => {
        try {
            const res = await api.get(`/api/lists/${listId}`)
            setList(res.data)
            hasListRef.current = true
            setLoadError('')
        } catch (error) {
            logError('리스트를 불러오지 못했습니다.', error)
            // 이미 보여 주는 중이면 갱신 실패로 화면을 바꾸지 않음
            if (!hasListRef.current) setLoadError(error.response?.status === 404 ? 'notfound' : 'failed')
        }
    }, [listId])

    useEffect(() => {
        fetchList()
    }, [fetchList])

    const items = useMemo(() => list?.items || [], [list])
    const filters = readFilters(params)
    const { sort, type, genre, year } = filters
    const arranged = useMemo(() => arrangeItems(items, { sort, type, genre, year }), [items, sort, type, genre, year])
    const genres = useMemo(() => genreOptions(items), [items])
    const years = useMemo(() => yearOptions(items), [items])
    // 순위 리스트나 메모가 있는 리스트는 번호·메모가 보이는 목록이 기본, 나머지는 뮤직보드처럼 커버 격자
    const defaultView = list?.ranked || items.some((item) => item.note) ? 'rows' : 'grid'
    const view = VIEWS.includes(params.get('view')) ? params.get('view') : defaultView
    const totalPages = Math.max(1, Math.ceil(arranged.length / PAGE_SIZE))
    const page = Math.min(Math.max(Number(params.get('page')) || 1, 1), totalPages)
    const pageItems = arranged.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    const filtered = type !== 'all' || genre !== 'all' || year !== 'all'

    // 보기 상태는 주소에 남겨 새로고침·공유·뒤로 가기에도 유지. 기본값은 주소에서 뺌
    const updateParams = (changes, defaults = DEFAULTS) => {
        setParams((current) => {
            const next = new URLSearchParams(current)
            Object.entries(changes).forEach(([key, value]) => {
                if (value == null || value === defaults[key]) next.delete(key)
                else next.set(key, String(value))
            })
            return next
        }, { replace: true })
    }
    const changeFilter = (key, value) => updateParams({ [key]: value, page: null })
    const changeView = (value) => updateParams({ view: value }, { view: defaultView })
    const resetFilters = () => updateParams({ type: null, genre: null, year: null, page: null })
    const changePage = (next) => {
        updateParams({ page: next }, { page: 1 })
        itemsTopRef.current?.scrollIntoView({ block: 'start' })
    }

    const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/lists'))

    const handleLike = async () => {
        if (!user) {
            navigate('/login', { state: { from: location } })
            return
        }
        if (likePendingRef.current) return
        likePendingRef.current = true
        const previous = list
        setActionError('')
        setList((current) => ({
            ...current,
            liked: !current.liked,
            likeCount: Math.max(current.likeCount + (current.liked ? -1 : 1), 0),
        }))
        try {
            const res = await api.post(`/api/lists/${listId}/like`)
            setList((current) => ({ ...current, liked: res.data.liked, likeCount: res.data.likeCount }))
        } catch (error) {
            logError('리스트 좋아요에 실패했습니다.', error)
            setActionError('좋아요를 반영하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setList(previous)
        } finally {
            likePendingRef.current = false
        }
    }

    const listUrl = `${window.location.origin}/lists/${listId}`

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(listUrl)
            setCopied(true)
            window.clearTimeout(copiedTimerRef.current)
            copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000)
        } catch (error) {
            logError('Copy failed', error)
            toast('링크를 복사하지 못했습니다. 주소창의 링크를 직접 복사해 주세요.', { tone: 'error' })
        }
    }

    const share = async () => {
        try {
            await navigator.share({ title: list.title, url: listUrl })
        } catch (error) {
            // 공유 창을 닫은 것은 실패가 아님
            if (error?.name !== 'AbortError') logError('Share failed', error)
        }
    }

    const handleDelete = async () => {
        setDeleting(true)
        setActionError('')
        try {
            await api.delete(`/api/lists/${listId}`)
            toast('리스트를 삭제했습니다.')
            navigate('/lists', { replace: true })
        } catch (error) {
            logError('리스트를 삭제하지 못했습니다.', error)
            setActionError(error.response?.data?.message || '리스트를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
            setDeleting(false)
            setConfirmDelete(false)
        }
    }

    if (!list && !loadError) {
        return (
            <div className={`${SHELL} pt-8`} aria-busy="true">
                <div className={COLUMNS}>
                    <div>
                        <Skeleton circle width={56} height={56} />
                        <Skeleton height={36} width="60%" className="mt-4" />
                        <Skeleton count={3} className="mt-3" />
                        <div className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                            {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />)}
                        </div>
                    </div>
                    <Skeleton height={160} borderRadius={8} className="hidden lg:block" />
                </div>
            </div>
        )
    }

    if (!list) {
        const failed = loadError === 'failed'
        return (
            <div className={`${SHELL} pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role={failed ? 'alert' : undefined}
                    title={failed ? '리스트를 불러오지 못했습니다' : '리스트를 찾을 수 없습니다'}
                    description={failed ? '네트워크 상태를 확인하고 다시 시도해 주세요.' : '삭제되었거나 아직 공개되지 않은 리스트일 수 있습니다.'}
                    actionLabel={failed ? '다시 시도' : '리스트 둘러보기'}
                    actionTo={failed ? undefined : '/lists'}
                    onAction={failed ? () => { setLoadError(''); fetchList() } : undefined}
                />
            </div>
        )
    }

    const isOwner = Boolean(user?.username) && user.username === list.owner.username
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

    // 작성자는 편집·삭제, 다른 사람은 신고. 삭제 확인 중에는 좁은 화면 넘침을 막기 위해 편집 버튼 숨김
    const manage = isOwner ? (
        <>
            {!confirmDelete && (
                <Button variant="ghost" size="sm" to={`/lists/${list.id}/edit`}>
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    편집
                </Button>
            )}
            <OwnerActions
                itemLabel="리스트"
                confirming={confirmDelete}
                loading={deleting}
                hideEdit
                onRequestDelete={() => setConfirmDelete(true)}
                onConfirmDelete={handleDelete}
                onCancelDelete={() => setConfirmDelete(false)}
            />
        </>
    ) : (
        <ReportButton targetType="LIST" targetId={list.id} />
    )

    const sideActions = [
        {
            key: 'like',
            label: <>좋아요 <RollingNumber value={list.likeCount} /></>,
            onClick: handleLike,
            active: list.liked,
            leading: <LikeIcon icon={Heart} liked={list.liked} className="h-4 w-4" />,
        },
        { key: 'copy', label: <SwapText>{copied ? '복사됨' : '링크 복사'}</SwapText>, leading: <IconSwap from={Link2} to={Check} done={copied} />, onClick: copyLink },
        ...(canShare ? [{ key: 'share', label: '공유', leading: <Share2 className="h-4 w-4" aria-hidden="true" />, onClick: share }] : []),
    ]

    const heroCovers = Array.from(new Set(
        items
            .map((item) => (item.imageUrl || item.artistImage?.url || '').replace('100x100', '300x300'))
            .filter(Boolean),
    )).slice(0, 4)
    const bannerUrl = mediaUrl(list.bannerPath)
    const backdrop = bannerUrl || heroCovers[0] || ''

    return (
        <div className={`${SHELL} pt-2 md:pt-6`}>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 md:mb-4">
                <BackButton label="리스트" onClick={goBack} />
                <div className="flex flex-wrap items-center justify-end gap-1 lg:hidden">{manage}</div>
            </div>

            {/* 곡·앨범 상세 DetailHero와 같은 에디토리얼 카드: 선택적 상단 배너 + 커버 색 번짐 + 2×2 모자이크 */}
            <header className="mb-tint relative isolate overflow-hidden rounded-xl border border-mb-border/80 bg-mb-surface">
                {bannerUrl && (
                    <div className="relative aspect-[16/5] max-h-[240px] w-full overflow-hidden border-b border-mb-border/80 bg-mb-surface-2">
                        <img src={bannerUrl} alt={`${list.title} 배너`} className="h-full w-full object-cover" />
                    </div>
                )}
                {backdrop && (
                    <div aria-hidden="true" className="absolute inset-0 -z-10">
                        <div className="absolute -inset-16 bg-cover bg-center opacity-25 blur-3xl saturate-150" style={{ backgroundImage: `url("${backdrop}")` }} />
                        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/45 to-mb-surface" />
                    </div>
                )}
                <div className="flex flex-col items-center gap-4 p-4 text-center sm:flex-row sm:items-center sm:gap-7 sm:p-7 sm:text-left">
                    <ListCoverCollage covers={heroCovers} />

                    <div className="min-w-0 flex-1 max-sm:w-full">
                        <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-sm text-mb-text-2 sm:justify-start">
                            <span className="font-semibold">리스트</span>
                            {list.ranked && (
                                <span className="inline-flex items-center gap-1"><ListOrdered className="h-4 w-4" aria-hidden="true" />순위 리스트</span>
                            )}
                            {list.private && (
                                <span className="inline-flex items-center gap-1"><Lock className="h-4 w-4" aria-hidden="true" />비공개</span>
                            )}
                        </div>

                        <h1 className="mt-1 text-headline-sm font-bold leading-tight text-mb-text sm:text-display-sm [overflow-wrap:anywhere]">{list.title}</h1>

                        {list.description && (
                            <div className="text-center sm:text-left">
                                <ExpandableComment
                                    text={list.description}
                                    className="mx-auto mt-2 max-w-[68ch] whitespace-pre-wrap text-body leading-relaxed text-mb-text [overflow-wrap:break-word] sm:mx-0"
                                />
                            </div>
                        )}

                        <div className="mt-3 flex flex-col items-center gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-start sm:gap-x-3 sm:gap-y-2">
                            <div className="flex items-center gap-2">
                                <UserLink decorative userId={list.owner.id} username={list.owner.username} className="shrink-0 rounded-full">
                                    <Avatar name={list.owner.username} path={list.owner.avatarPath} size={28} />
                                </UserLink>
                                <UserLink userId={list.owner.id} username={list.owner.username} className="text-body font-semibold text-mb-text hover:underline">
                                    {list.owner.username}
                                </UserLink>
                            </div>
                            <p className="flex items-center justify-center gap-1.5 text-sm tabular-nums text-mb-text-2 sm:justify-start">
                                <span aria-hidden="true" className="hidden sm:inline">·</span>
                                <span>{formatDate(list.updatedAt)}<span className="hidden sm:inline"> 업데이트</span></span>
                                <span aria-hidden="true">·</span>
                                <span><span className="hidden sm:inline">항목 </span>{list.itemCount}개</span>
                            </p>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 border-t border-mb-border/70 pt-2.5 sm:justify-start lg:hidden">
                            <LikeButton label="리스트 좋아요" count={list.likeCount} liked={list.liked} onClick={handleLike} />
                            {canShare ? (
                                <span className="hidden sm:inline-flex">
                                    <CopyLinkButton />
                                </span>
                            ) : (
                                <CopyLinkButton />
                            )}
                            {canShare && (
                                <Button variant="ghost" onClick={share} className="px-3">
                                    <Share2 className="h-4 w-4" aria-hidden="true" />
                                    공유
                                </Button>
                            )}
                        </div>
                        <ErrorNotice className="mt-2">{actionError}</ErrorNotice>
                    </div>

                    <div className="hidden shrink-0 flex-col items-end justify-between self-stretch lg:flex">
                        <div className="flex items-center gap-1">{manage}</div>
                        <dl className="grid grid-cols-3 divide-x divide-mb-border rounded-lg border border-mb-border/80 bg-mb-surface/80 px-1 py-2 text-center">
                            <div className="flex flex-col-reverse px-3">
                                <dt className="text-sm text-mb-text-2">항목</dt>
                                <dd className="text-section font-bold tabular-nums text-mb-text"><RollingNumber value={list.itemCount} /></dd>
                            </div>
                            <div className="flex flex-col-reverse px-3">
                                <dt className="text-sm text-mb-text-2">좋아요</dt>
                                <dd className="text-section font-bold tabular-nums text-mb-text"><RollingNumber value={list.likeCount} /></dd>
                            </div>
                            <div className="flex flex-col-reverse px-3">
                                <dt className="text-sm text-mb-text-2">댓글</dt>
                                <dd className="text-section font-bold tabular-nums text-mb-text"><RollingNumber value={list.commentCount} /></dd>
                            </div>
                        </dl>
                    </div>
                </div>
            </header>

            <div className={`mt-5 md:mt-8 ${COLUMNS}`}>
                <div className="min-w-0">
                    <section aria-label={`${list.title} 항목`}>
                        {items.length === 0 ? (
                            <EmptyState
                                title="아직 담긴 항목이 없습니다"
                                description={list.private
                                    ? '비공개 리스트라 곡이나 앨범을 담아도 나만 볼 수 있습니다.'
                                    : '항목이 없는 리스트는 나만 볼 수 있습니다. 곡이나 앨범을 담으면 모두에게 공개됩니다.'}
                                actionLabel="곡·앨범 담기"
                                actionTo={`/lists/${list.id}/edit`}
                            />
                        ) : (
                            <>
                                <div ref={itemsTopRef} className="scroll-mt-20">
                                    <ListToolbar
                                        filters={filters}
                                        genres={genres}
                                        years={years}
                                        onChange={changeFilter}
                                        view={view}
                                        onView={changeView}
                                    />
                                </div>
                                {filtered && (
                                    <p className="mt-2 flex items-center gap-1 text-sm text-mb-text-2" role="status">
                                        {items.length}개 중 {arranged.length}개
                                        <Button variant="ghost" size="sm" onClick={resetFilters}>필터 초기화</Button>
                                    </p>
                                )}
                                <div className="mt-6">
                                    {arranged.length === 0 ? (
                                        <EmptyState
                                            title="조건에 맞는 항목이 없습니다"
                                            description="다른 종류나 장르, 연도를 골라 보세요."
                                            actionLabel="필터 초기화"
                                            onAction={resetFilters}
                                        />
                                    ) : view === 'rows' ? (
                                        <ItemRows items={pageItems} numbered={list.ranked} />
                                    ) : (
                                        <ItemGrid items={pageItems} numbered={list.ranked} />
                                    )}
                                </div>
                                <div className="mt-5 md:mt-8">
                                    <Pagination page={page} totalPages={totalPages} onChange={changePage} label="리스트 항목 페이지" />
                                </div>
                            </>
                        )}
                    </section>

                    <CommentSection
                        baseUrl={`/api/lists/${listId}`}
                        reportType="LIST_COMMENT"
                        count={list.commentCount}
                        onChanged={fetchList}
                    />
                </div>

                <aside aria-label="리스트 동작과 다른 리스트" className="min-w-0 space-y-8">
                    <div className="hidden lg:block">
                        <ActionList items={sideActions} />
                        <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
                    </div>
                    <OtherLists key={list.id} ownerId={list.owner.id} ownerName={list.owner.username} currentId={list.id} mine={isOwner} />
                </aside>
            </div>
        </div>
    )
}
