import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, Heart, Link2, ListOrdered, Lock, Music, Share2 } from 'lucide-react'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import CommentSection from '../components/content/CommentSection'
import { contentMenuItems } from '../components/content/contentMenu'
import { DeleteConfirm } from '../components/content/OwnerActions'
import HideDialog from '../components/content/HideDialog'
import ReportDialog from '../components/content/ReportDialog'
import { ItemGrid, ItemRows } from '../components/lists/ListItems'
import ListToolbar from '../components/lists/ListToolbar'
import OtherLists from '../components/lists/OtherLists'
import { ITEM_SORTS, ITEM_TYPES, arrangeItems, genreOptions, yearOptions } from '../components/lists/listItemUtils'
import DetailCoverHead from '../components/song/DetailCoverHead'
import {
    Avatar,
    BackButton,
    Button,
    EmptyState,
    ErrorNotice,
    ExpandableComment,
    IconSwap,
    LikeIcon,
    OperatorBadge,
    OverflowMenu,
    Pagination,
    RollingNumber,
    RoundButton,
    Skeleton,
    UserLink,
} from '../components/ui'
import { artistPhotoUrl } from '../utils/commons'
import { coverAt } from '../utils/coverUrl'
import { isDirectEntry, replacedState } from '../utils/directEntry'
import { formatDate } from '../utils/formatDate'
import { LIKE_FAILED } from '../utils/likes'
import { logError } from '../utils/logError'
import { mediaUrl } from '../utils/media'
import { isCanceled } from '../hooks/useApiData'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useLikes from '../hooks/useLikes'
import { rememberChange } from '../hooks/useListSnapshot'

const SHELL = 'mx-auto max-w-[1200px] px-5 md:px-10'
const PAGE_SIZE = 30
// 댓글 아래에 다른 리스트가 이어지므로 이만큼만 먼저 보임
const COMMENTS_SHOWN = 5
const VIEWS = ['grid', 'rows']
const DEFAULTS = { sort: 'order', type: '', genre: '', year: '', view: 'grid' }
// 머리와 불러오는 동안의 골격이 함께 쓰는 제목·설명 글자. 설명은 색 면 위에서도 읽히도록 한 단계 굵게
const TITLE = 'text-stat font-bold leading-[1.35] tracking-[-0.02em] md:text-display md:leading-tight md:tracking-[-0.025em]'
const DESCRIPTION = 'max-w-[36em] text-base font-medium leading-[1.7] md:text-lead md:leading-[1.75]'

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

// 색 머리 안의 대표 커버(칸 폭을 채움). 항목 4개 이상은 2×2 모자이크, 1~3개는 첫 커버, 없으면 음표 자리.
// 불러오지 못한 이미지는 빼고 남은 커버로 다시 구성해 빈 회색 칸 방지
function ListThumb({ covers }) {
    const [failed, setFailed] = useState(() => new Set())
    const usable = covers.filter((src) => !failed.has(src))
    const drop = (src) => setFailed((current) => new Set(current).add(src))
    const frame = 'aspect-square w-full overflow-hidden rounded-[10px] bg-mb-on-cover-hover'

    if (usable.length === 0) {
        return (
            <div aria-hidden="true" className={`${frame} flex items-center justify-center text-mb-on-cover-2`}>
                <Music className="h-8 w-8 sm:h-12 sm:w-12" strokeWidth={1.5} />
            </div>
        )
    }
    if (usable.length < 4) {
        return (
            <div aria-hidden="true" className={`${frame} mb-cover-lift-head`}>
                <img src={usable[0]} alt="" onError={() => drop(usable[0])} className="h-full w-full object-cover" />
            </div>
        )
    }
    return (
        <div aria-hidden="true" className={`${frame} mb-cover-lift-head grid grid-cols-2 grid-rows-2`}>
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

    const [savedList, setList] = useState(null)
    const { withLike, toggleLike } = useLikes()
    const list = withLike(savedList)
    const [loadError, setLoadError] = useState('')
    const [confirmDelete, setConfirmDelete] = useState(false)
    const [deleting, setDeleting] = useState(false)
    const [reporting, setReporting] = useState(false)
    const [hiding, setHiding] = useState(false)
    const [actionError, setActionError] = useState('')
    const [copied, setCopied] = useState(false)
    const hasListRef = useRef(false)
    const copiedTimerRef = useRef(0)
    const itemsTopRef = useRef(null)
    const menuButtonRef = useRef(null)
    useDocumentTitle(list?.title || '리스트')
    useEffect(() => () => window.clearTimeout(copiedTimerRef.current), [])

    // signal은 첫 조회에만 넘김. 좋아요·댓글 뒤의 갱신은 취소하지 않음
    const fetchList = useCallback((signal) => api.get(`/api/lists/${listId}`, { signal })
        .then((res) => {
            if (signal?.aborted) return
            setList(res.data)
            hasListRef.current = true
            setLoadError('')
        })
        .catch((error) => {
            if (isCanceled(error, signal)) return
            logError('리스트를 불러오지 못했습니다.', error)
            // 이미 보여 주는 중이면 갱신 실패로 화면을 바꾸지 않음
            if (!hasListRef.current) setLoadError(error.response?.status === 404 ? 'notfound' : 'failed')
        }), [listId])

    useEffect(() => {
        const controller = new AbortController()
        fetchList(controller.signal)
        return () => controller.abort()
    }, [fetchList])

    // 리스트 목록의 카드에는 작성 시각이 없어 번호만으로 맞춤
    useEffect(() => {
        if (list) rememberChange({ id: list.id }, { likeCount: list.likeCount, commentCount: list.commentCount })
    }, [list])

    const items = useMemo(() => list?.items || [], [list])
    const filters = readFilters(params)
    const { sort, type, genre, year } = filters
    const arranged = useMemo(() => arrangeItems(items, { sort, type, genre, year }), [items, sort, type, genre, year])
    const genres = useMemo(() => genreOptions(items), [items])
    const years = useMemo(() => yearOptions(items), [items])
    // 순위 리스트든 아니든 커버 격자로 열림. 순위 리스트만 번호를 붙임
    const view = VIEWS.includes(params.get('view')) ? params.get('view') : DEFAULTS.view
    const totalPages = Math.max(1, Math.ceil(arranged.length / PAGE_SIZE))
    const page = Math.min(Math.max(Number(params.get('page')) || 1, 1), totalPages)
    const pageItems = arranged.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    const filtered = Boolean(type || genre || year)

    // 보기 상태는 주소에 남겨 새로고침·공유·뒤로 가기에도 유지. 기본값은 주소에서 뺌
    const updateParams = (changes, defaults = DEFAULTS) => {
        setParams((current) => {
            const next = new URLSearchParams(current)
            Object.entries(changes).forEach(([key, value]) => {
                if (value == null || value === defaults[key]) next.delete(key)
                else next.set(key, String(value))
            })
            return next
        }, { replace: true, state: replacedState(location) })
    }
    const changeFilter = (key, value) => updateParams({ [key]: value, page: null })
    const changeView = (value) => updateParams({ view: value })
    const resetFilters = () => updateParams({ type: null, genre: null, year: null, page: null })
    const changePage = (next) => {
        updateParams({ page: next }, { page: 1 })
        itemsTopRef.current?.scrollIntoView({ block: 'start' })
    }

    const goBack = () => (isDirectEntry(location) ? navigate('/lists') : navigate(-1))

    const handleLike = async () => {
        if (!user) {
            navigate('/login', { state: { from: location } })
            return
        }
        setActionError('')
        const error = await toggleLike(`/api/lists/${listId}/like`, list, ({ liked, likeCount }) => setList((current) => ({ ...current, liked, likeCount })))
        if (!error) return
        logError('리스트 좋아요에 실패했습니다.', error)
        setActionError(LIKE_FAILED)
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
        // 불러온 뒤 화면이 밀리지 않도록 작은 색 머리와 같은 칸·글자 크기의 연회색 띠 + 본문 골격
        return (
            <div aria-busy="true">
                <div className="bg-mb-cover">
                    <div className="mx-auto max-w-[1200px] px-5 pb-10 pt-16 md:px-10 md:pb-12 md:pt-[68px]">
                        <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-x-5 gap-y-4 md:grid-cols-[160px_minmax(0,1fr)] md:items-start md:gap-x-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-x-10">
                            <Skeleton height="auto" borderRadius={10} containerClassName="flex" style={{ aspectRatio: '1 / 1' }} />
                            <div className="contents md:block">
                                <div className="min-w-0">
                                    <div className={`${TITLE} md:-mt-1`}><Skeleton width="60%" /></div>
                                    <div className="mt-2.5 flex items-center gap-2.5 md:mt-3">
                                        <Skeleton circle width={32} height={32} containerClassName="flex" />
                                        <div className="min-w-0 flex-1 text-sm">
                                            <Skeleton width="40%" />
                                            <div className="md:hidden"><Skeleton width="60%" /></div>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-span-2 min-w-0 md:mt-5">
                                    <div className={DESCRIPTION}><Skeleton width="90%" /><Skeleton width="55%" /></div>
                                    <div className="mt-5 flex h-12 items-center gap-2.5 md:mt-6">
                                        <Skeleton height={44} width={112} borderRadius={9999} containerClassName="flex" />
                                        <Skeleton circle width={48} height={48} containerClassName="flex" />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                <div className={`${SHELL} mt-8 md:mt-10`}>
                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
                        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} height="auto" borderRadius={10} style={{ aspectRatio: '1 / 1' }} />)}
                    </div>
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

    const menuItems = contentMenuItems({
        user,
        isOwner,
        onEdit: () => navigate(`/lists/${list.id}/edit`),
        onDelete: () => setConfirmDelete(true),
        onReport: () => setReporting(true),
        onHide: () => setHiding(true),
    })

    const bannerUrl = mediaUrl(list.bannerPath)
    const thumbs = Array.from(new Set(
        items
            .map((item) => (item.type === 'ARTIST' ? artistPhotoUrl(item.artistImage) : coverAt(item.imageUrl, 300)))
            .filter(Boolean),
    ))

    const top = (
        <>
            <BackButton label="리스트" onClick={goBack} />
            <div className="-mr-3 flex flex-wrap items-center justify-end gap-1">
                {confirmDelete ? (
                    <DeleteConfirm
                        itemLabel="리스트"
                        loading={deleting}
                        onConfirm={handleDelete}
                        onCancel={() => setConfirmDelete(false)}
                        returnFocusRef={menuButtonRef}
                        // 좁은 화면에서 두 줄이 되면 질문과 단추 글자의 오른쪽 끝을 맞춤
                        className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 max-sm:[&>span:first-child]:pr-3"
                    />
                ) : <OverflowMenu items={menuItems} buttonRef={menuButtonRef} />}
            </div>
        </>
    )

    const headText = (
        <>
            {/* 커버 옆에서는 글자 윗부분이 커버 위 끝과 맞도록 줄 높이의 빈 부분만큼 위로 */}
            <h1 className={`${TITLE} text-mb-text [overflow-wrap:anywhere] [text-wrap:balance] ${bannerUrl ? '' : 'md:-mt-1'}`}>{list.title}</h1>
            <div className="mt-2.5 flex min-w-0 items-center gap-2.5 md:mt-3">
                <UserLink decorative userId={list.owner.id} username={list.owner.username} className="shrink-0 rounded-full">
                    <Avatar name={list.owner.username} path={list.owner.avatarPath} operator={list.owner.operator} size={32} />
                </UserLink>
                <div className="min-w-0 md:flex md:items-center md:gap-x-1.5">
                    <p className="mb-hit-box truncate text-sm">
                        <UserLink userId={list.owner.id} username={list.owner.username} className="mb-hit font-semibold text-mb-text hover:underline">
                            {list.owner.username}
                        </UserLink>
                        {list.owner.operator && <OperatorBadge className="ml-1.5" />}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-mb-text-2 md:shrink-0">
                        <span aria-hidden="true" className="max-md:hidden">·</span>
                        <span>{formatDate(list.updatedAt)}<span className="max-sm:hidden"> 업데이트</span></span>
                        <span aria-hidden="true">·</span>
                        <span>항목 {list.itemCount}개</span>
                    </p>
                </div>
            </div>
            {(list.ranked || list.private) && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-mb-text-2 md:mt-2.5">
                    {list.ranked && (
                        <span className="inline-flex items-center gap-1"><ListOrdered className="h-4 w-4" aria-hidden="true" />순위 리스트</span>
                    )}
                    {list.private && (
                        <span className="inline-flex items-center gap-1"><Lock className="h-4 w-4" aria-hidden="true" />비공개</span>
                    )}
                </p>
            )}
        </>
    )

    // 좋아요는 수와 함께 머리 알약, 링크는 둥근 단추. 공유 시트는 넓은 화면에서 복사와 겹치지 않도록 lg 미만에서만
    // md의 위 안쪽 여백은 머리 틀이 주는 16px에 더해 작성자 줄과 20px을 띄우는 값
    const headExtra = (
        <div className="md:pt-1">
            {list.description && (
                <ExpandableComment
                    text={list.description}
                    lines={3}
                    className={`${DESCRIPTION} whitespace-pre-wrap text-mb-text [overflow-wrap:break-word]`}
                />
            )}
            <div className={`flex flex-wrap items-center gap-2.5 ${list.description ? 'mt-5 md:mt-6' : ''}`}>
                <Button
                    variant={list.liked ? 'cover' : 'coverLine'}
                    aria-pressed={list.liked}
                    aria-label={`리스트 좋아요 ${list.likeCount}개`}
                    onClick={handleLike}
                >
                    <LikeIcon icon={Heart} liked={list.liked} className="h-4 w-4" />
                    좋아요 <RollingNumber value={list.likeCount} />
                </Button>
                {/* 이름표를 감싼 칸까지 함께 숨겨야 빈칸이 줄 간격을 차지하지 않음 */}
                <span className={canShare ? 'max-lg:hidden' : undefined}>
                    <RoundButton tone="cover" label={copied ? '복사됨' : '링크 복사'} onClick={copyLink}>
                        <IconSwap from={Link2} to={Check} done={copied} />
                    </RoundButton>
                </span>
                {canShare && (
                    <span className="lg:hidden">
                        <RoundButton tone="cover" label="공유" onClick={share}>
                            <Share2 aria-hidden="true" />
                        </RoundButton>
                    </span>
                )}
                <span className="sr-only" role="status">{copied ? '링크를 복사했습니다' : ''}</span>
            </div>
            <ErrorNotice className="mt-2">{actionError}</ErrorNotice>
        </div>
    )

    return (
        <div className="pb-8 md:pb-16">
            {bannerUrl ? (
                // 배너는 R2라 색을 뽑을 수 없어 배너를 그대로 보이고 그 아래는 흰 머리
                <header className="mx-auto max-w-[1200px] px-5 md:px-10">
                    <div className="flex min-h-14 items-center justify-between gap-2 pt-1">{top}</div>
                    <div className="mt-2 aspect-[16/5] max-h-[280px] w-full overflow-hidden rounded-[18px] bg-mb-surface-2 md:mt-3">
                        <img src={bannerUrl} alt={`${list.title} 배너`} className="h-full w-full object-cover" />
                    </div>
                    <div className="mt-6 max-w-[860px] md:mt-8">
                        {headText}
                        <div className="mt-4">{headExtra}</div>
                    </div>
                </header>
            ) : (
                <DetailCoverHead
                    compact
                    cover={thumbs[0]}
                    label="리스트 정보"
                    top={top}
                    art={<ListThumb covers={thumbs} />}
                    extra={headExtra}
                >
                    {headText}
                </DetailCoverHead>
            )}

            <div className={SHELL}>
                <section aria-label={`${list.title} 항목`} className="mt-8 md:mt-10">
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
                                    onReset={filtered ? resetFilters : null}
                                    view={view}
                                    onView={changeView}
                                />
                            </div>
                            {filtered && (
                                <p className="mt-3 text-sm text-mb-text-2" role="status">{items.length}개 중 {arranged.length}개</p>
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
                                    <ItemGrid items={pageItems} numbered={list.ranked && sort === 'order'} preview />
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
                    titled
                    placeholder={isOwner ? undefined : `${list.owner.username}님에게 댓글 남기기`}
                    count={list.commentCount}
                    onChanged={() => fetchList()}
                    foldAt={COMMENTS_SHOWN}
                    className="mt-12 md:mt-14"
                />

                <OtherLists
                    key={list.id}
                    ownerId={list.owner.id}
                    ownerName={list.owner.username}
                    currentId={list.id}
                    mine={isOwner}
                    className="mt-12 md:mt-14"
                />
            </div>
            {reporting && <ReportDialog targetType="LIST" targetId={list.id} onClose={() => setReporting(false)} />}
            {hiding && (
                <HideDialog
                    targetType="LIST"
                    targetId={list.id}
                    noun="리스트"
                    onHidden={() => navigate('/lists', { replace: true })}
                    onClose={() => setHiding(false)}
                />
            )}
        </div>
    )
}
