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
import { artistPhotoUrl } from '../utils/commons'
import { formatDate } from '../utils/formatDate'
import { logError } from '../utils/logError'
import { mediaUrl } from '../utils/media'
import useDocumentTitle from '../hooks/useDocumentTitle'

const SHELL = 'mx-auto max-w-[1200px] px-4 pb-8 md:px-6 md:pb-16'
const COLUMNS = 'grid grid-cols-1 gap-x-8 lg:grid-cols-[minmax(0,1fr)_340px]'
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

// 배너가 없을 때의 대표 커버. 항목 4개 이상은 2×2 모자이크, 1~3개는 첫 커버, 없으면 음표 자리.
// 불러오지 못한 이미지는 빼고 남은 커버로 다시 구성해 빈 회색 칸 방지
function ListThumb({ covers }) {
    const [failed, setFailed] = useState(() => new Set())
    const usable = covers.filter((src) => !failed.has(src))
    const drop = (src) => setFailed((current) => new Set(current).add(src))
    const frame = 'h-[88px] w-[88px] shrink-0 overflow-hidden rounded-lg bg-mb-surface-2 ring-1 ring-black/[0.08] shadow-sm sm:h-[176px] sm:w-[176px]'

    if (usable.length === 0) {
        return (
            <div aria-hidden="true" className={`${frame} flex items-center justify-center text-mb-text-2/60`}>
                <Music className="h-8 w-8 sm:h-12 sm:w-12" strokeWidth={1.5} />
            </div>
        )
    }
    if (usable.length < 4) {
        return (
            <div aria-hidden="true" className={frame}>
                <img src={usable[0]} alt="" onError={() => drop(usable[0])} className="h-full w-full object-cover" />
            </div>
        )
    }
    return (
        <div aria-hidden="true" className={`${frame} grid grid-cols-2 grid-rows-2 gap-px bg-mb-surface`}>
            {usable.slice(0, 4).map((src) => <img key={src} src={src} alt="" onError={() => drop(src)} className="h-full w-full object-cover" />)}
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
            <div className={`${SHELL} pt-2 md:pt-6`} aria-busy="true">
                <div className={COLUMNS}>
                    <Skeleton width={72} height={20} className="my-3 lg:col-start-1 lg:row-start-1" />
                    <div className="mt-3 md:mt-4 lg:col-start-1 lg:row-start-2">
                        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-4 rounded-lg border border-mb-border/80 bg-mb-surface p-4 sm:grid-cols-[176px_minmax(0,1fr)] sm:gap-x-6 sm:p-6">
                            <Skeleton height="auto" borderRadius={8} style={{ aspectRatio: '1 / 1' }} />
                            <div className="min-w-0 self-center sm:self-start">
                                <div className="flex items-center gap-2.5">
                                    <Skeleton circle width={32} height={32} />
                                    <div className="min-w-0 flex-1">
                                        <Skeleton width="30%" />
                                        <Skeleton width="45%" />
                                    </div>
                                </div>
                                <Skeleton height={28} width="60%" className="mt-2.5 sm:mt-4" />
                                <Skeleton count={2} className="mt-2.5 max-sm:hidden" />
                            </div>
                        </div>
                        <div className="mt-14 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                            {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />)}
                        </div>
                    </div>
                    <Skeleton height={100} borderRadius={8} className="hidden lg:col-start-2 lg:row-start-2 lg:mt-4 lg:block" />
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

    // 데스크톱 사이드바는 즉시 복사되는 링크 복사만 두고 OS 공유 시트 중복 노출 방지
    const sideActions = [
        {
            key: 'like',
            label: <>좋아요 <RollingNumber value={list.likeCount} /></>,
            onClick: handleLike,
            active: list.liked,
            leading: <LikeIcon icon={Heart} liked={list.liked} className="h-4 w-4" />,
        },
        { key: 'copy', label: <SwapText>{copied ? '복사됨' : '링크 복사'}</SwapText>, leading: <IconSwap from={Link2} to={Check} done={copied} />, onClick: copyLink },
    ]

    const bannerUrl = mediaUrl(list.bannerPath)
    const thumbs = Array.from(new Set(
        items
            .map((item) => (item.type === 'ARTIST' ? artistPhotoUrl(item.artistImage) : item.imageUrl?.replace('100x100', '300x300')))
            .filter(Boolean),
    ))

    return (
        <div className={`${SHELL} pt-2 md:pt-6`}>
            <div className={COLUMNS}>
                <div className="flex flex-wrap items-center justify-between gap-2 lg:col-start-1 lg:row-start-1">
                    <BackButton label="리스트" onClick={goBack} />
                    <div className="-mr-3 flex flex-wrap items-center justify-end gap-1">{manage}</div>
                </div>

                <div className="mt-3 min-w-0 md:mt-4 lg:col-start-1 lg:row-start-2">
                    {/* 사이드 판과 같은 흰 판에 대표 커버와 글 머리. 커버 색은 곡 상세 히어로보다 훨씬 옅게 깔아 판의 흰색 유지 */}
                    <header className="relative isolate overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                        {bannerUrl ? (
                            <div className="aspect-[16/5] max-h-[240px] w-full overflow-hidden border-b border-mb-border/80 bg-mb-surface-2">
                                <img src={bannerUrl} alt={`${list.title} 배너`} className="h-full w-full object-cover" />
                            </div>
                        ) : thumbs[0] && (
                            <div aria-hidden="true" className="absolute inset-0 -z-10">
                                <div className="absolute -inset-16 bg-cover bg-center opacity-[0.08] blur-3xl saturate-150" style={{ backgroundImage: `url("${thumbs[0]}")` }} />
                                <div className="absolute inset-0 bg-gradient-to-b from-transparent to-mb-surface" />
                            </div>
                        )}
                        <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 sm:grid-cols-[176px_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-6 sm:p-6">
                            {!bannerUrl && (
                                <div className="sm:row-span-2">
                                    <ListThumb covers={thumbs} />
                                </div>
                            )}
                            <div className={`min-w-0 self-center sm:self-start ${bannerUrl ? 'col-span-2' : ''}`}>
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <UserLink decorative userId={list.owner.id} username={list.owner.username} className="shrink-0 rounded-full">
                                        <Avatar name={list.owner.username} path={list.owner.avatarPath} size={32} />
                                    </UserLink>
                                    <div className="min-w-0">
                                        <UserLink userId={list.owner.id} username={list.owner.username} className="block truncate text-sm font-semibold text-mb-text hover:underline">
                                            {list.owner.username}
                                        </UserLink>
                                        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-mb-text-2">
                                            <span>{formatDate(list.updatedAt)}<span className="max-sm:hidden"> 업데이트</span></span>
                                            <span aria-hidden="true">·</span>
                                            <span>항목 {list.itemCount}개</span>
                                        </p>
                                    </div>
                                </div>
                                <h1 className="mt-2.5 text-lead font-bold leading-snug text-mb-text sm:mt-4 sm:text-headline sm:leading-tight [overflow-wrap:anywhere]">{list.title}</h1>
                                {(list.ranked || list.private) && (
                                    <p className="mt-1 flex items-center gap-3 text-sm text-mb-text-2">
                                        {list.ranked && (
                                            <span className="inline-flex items-center gap-1"><ListOrdered className="h-4 w-4" aria-hidden="true" />순위 리스트</span>
                                        )}
                                        {list.private && (
                                            <span className="inline-flex items-center gap-1"><Lock className="h-4 w-4" aria-hidden="true" />비공개</span>
                                        )}
                                    </p>
                                )}
                            </div>
                            <div className={`col-span-2 min-w-0 ${bannerUrl ? '' : 'sm:col-span-1 sm:col-start-2'}`}>
                                {list.description && (
                                    <ExpandableComment
                                        text={list.description}
                                        lines={3}
                                        className="max-w-[60ch] whitespace-pre-wrap text-body leading-relaxed text-mb-text [overflow-wrap:break-word]"
                                    />
                                )}
                                <div className="-ml-2 mt-2 flex flex-wrap items-center gap-1 lg:hidden">
                                    <LikeButton label="리스트 좋아요" count={list.likeCount} liked={list.liked} onClick={handleLike} />
                                    {canShare ? (
                                        <Button variant="ghost" size="sm" onClick={share}>
                                            <Share2 className="h-4 w-4" aria-hidden="true" />
                                            공유
                                        </Button>
                                    ) : (
                                        <CopyLinkButton />
                                    )}
                                </div>
                                <ErrorNotice className="mt-2">{actionError}</ErrorNotice>
                            </div>
                        </div>
                    </header>

                    <section aria-label={`${list.title} 항목`} className="mt-6 md:mt-8">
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
                                        resultCount={arranged.length}
                                        onChange={changeFilter}
                                        onReset={resetFilters}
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
                                <div className="mt-3 md:mt-4">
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
                                        <ItemGrid items={pageItems} numbered={sort === 'order'} ranked={list.ranked} preview />
                                    )}
                                </div>
                                {totalPages > 1 && (
                                    <div className="mt-5 md:mt-8">
                                        <Pagination page={page} totalPages={totalPages} onChange={changePage} label="리스트 항목 페이지" />
                                    </div>
                                )}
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

                <aside aria-label="리스트 동작과 다른 리스트" className="mt-10 min-w-0 space-y-8 lg:col-start-2 lg:row-start-2 lg:mt-4">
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
