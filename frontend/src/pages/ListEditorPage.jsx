import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Check, CircleHelp, GripVertical, Search, X } from 'lucide-react'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import UnsavedDialog from '../components/content/UnsavedDialog'
import ListBannerPicker from '../components/lists/ListBannerPicker'
import ListMusicPicker from '../components/lists/ListMusicPicker'
import { itemKey, TYPE_LABEL } from '../components/lists/listItemUtils'
import { BackButton, Card, EmptyState, ErrorNotice, Skeleton, SubjectArt, SubmitButton, FIELD_CLASS } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useUnsavedGuard from '../hooks/useUnsavedGuard'
import { prepareBannerBlob } from '../utils/bannerImage'
import { kick } from '../utils/kick'
import { logError } from '../utils/logError'
import { mediaEnabled, mediaUrl } from '../utils/media'

const FIELD = `${FIELD_CLASS} py-2`
const ICON_BUTTON = 'mb-press inline-flex h-11 w-11 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent'
// 정보 카드 안 제목·설명칸. 흰 카드 위 흰 칸이라 경계는 3:1 입력 테두리, 초점은 코발트 테두리 + 옅은 고리
const SOFT_FIELD = 'w-full rounded-lg border border-mb-input-border bg-mb-surface px-3 text-base text-mb-text placeholder:text-mb-text-2 transition-[border-color,box-shadow] duration-150 hover:border-mb-text-2 focus-visible:border-mb-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-mb-accent-soft aria-[invalid=true]:border-mb-danger md:text-body'
const SHELL = 'mx-auto max-w-[1200px] px-4 pb-8 md:px-6 md:pb-16'
const MAX_ITEMS = 100
const MAX_TITLE = 100
const MAX_DESCRIPTION = 1000
const MAX_NOTE = 300
// 저장됨 표시를 잠깐 보여 준 뒤 이동
const DONE_HOLD_MS = 500
// 새 항목 추가 요청 동시 개수. 서버가 리스트 행을 잠가 차례로 붙이고, 최종 순서는 뒤의 순서 저장이 정함
const ADD_CONCURRENCY = 4

// 작업을 limit개씩 동시에 실행. 하나가 실패하면 새 작업은 시작하지 않고, 진행 중인 작업이 끝난 뒤 첫 오류를 던짐.
// 끝난 작업의 결과는 각 작업이 이미 반영했으므로 다시 저장할 때 같은 항목을 또 추가하지 않음
async function runLimited(tasks, limit) {
    let next = 0
    let failure = null
    const worker = async () => {
        while (!failure && next < tasks.length) {
            const task = tasks[next]
            next += 1
            try {
                await task()
            } catch (error) {
                if (!failure) failure = { error }
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker))
    if (failure) throw failure.error
}

const signatureOf = (title, description, options, items) =>
    JSON.stringify([title, description, options, items.map((item) => [itemKey(item), item.note])])
const EMPTY_OPTIONS = { ranked: false, private: false, pinned: false }
const EMPTY_SIGNATURE = signatureOf('', '', EMPTY_OPTIONS, [])

// 단추에서 말풍선까지 포인터가 옮겨 가는 동안 닫히지 않도록 두는 여유
const HELP_HIDE_DELAY_MS = 300
// 말풍선 자리가 모두 같은 fieldset 위라 동시에 하나만 열림
let closeOpenHelp = null

// 설명 말풍선. 위치 기준은 설정 fieldset이라 좁은 칸에서도 카드 폭 안에 펼쳐짐.
// 포인터를 말풍선 위로 옮겨도 유지되고, 어느 상태든 Esc로 닫힘(WCAG 1.4.13)
function HelpTip({ id, label, text }) {
    const [open, setOpen] = useState(false)
    const rootRef = useRef(null)
    const hoveredRef = useRef(false)
    const focusedRef = useRef(false)
    const timerRef = useRef(null)

    const close = useCallback(() => {
        clearTimeout(timerRef.current)
        setOpen(false)
    }, [])

    const sync = (delay = 0) => {
        clearTimeout(timerRef.current)
        if (hoveredRef.current || focusedRef.current) {
            if (closeOpenHelp && closeOpenHelp !== close) closeOpenHelp()
            closeOpenHelp = close
            setOpen(true)
        } else if (delay) {
            timerRef.current = setTimeout(() => setOpen(false), delay)
        } else {
            setOpen(false)
        }
    }

    useEffect(() => () => {
        clearTimeout(timerRef.current)
        if (closeOpenHelp === close) closeOpenHelp = null
    }, [close])

    useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => { if (event.key === 'Escape') close() }
        const onPointerDown = (event) => {
            if (!rootRef.current?.contains(event.target)) close()
        }
        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown)
        return () => {
            document.removeEventListener('keydown', onKeyDown)
            document.removeEventListener('pointerdown', onPointerDown)
        }
    }, [open, close])

    // 터치는 탭으로 토글하고, 마우스는 호버와 키보드 초점으로 열고 닫음
    const onPointerEnter = (event) => {
        if (event.pointerType !== 'mouse') return
        hoveredRef.current = true
        sync()
    }
    const onPointerLeave = (event) => {
        if (event.pointerType !== 'mouse') return
        hoveredRef.current = false
        sync(HELP_HIDE_DELAY_MS)
    }
    const onClick = () => {
        clearTimeout(timerRef.current)
        if (open) {
            close()
            return
        }
        if (closeOpenHelp && closeOpenHelp !== close) closeOpenHelp()
        closeOpenHelp = close
        setOpen(true)
    }

    return (
        <span ref={rootRef} className="inline-flex" onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
            <button
                type="button"
                aria-label={`${label} 설명`}
                aria-expanded={open}
                aria-describedby={id}
                onClick={onClick}
                onFocus={() => { focusedRef.current = true; sync() }}
                onBlur={() => { focusedRef.current = false; sync() }}
                className="relative inline-flex h-11 w-7 shrink-0 items-center justify-center rounded-md text-mb-text-2 before:absolute before:-inset-x-2 before:inset-y-0 before:content-[''] hover:text-mb-text"
            >
                <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
            <span
                role="tooltip"
                id={id}
                className={`absolute inset-x-0 bottom-full z-10 mb-2 rounded-md bg-mb-text px-3 py-2 text-sm leading-snug text-mb-surface transition-opacity duration-150 ${open ? 'visible opacity-100' : 'pointer-events-none invisible opacity-0'}`}
            >
                {text}
            </span>
        </span>
    )
}

// 설명은 라벨 밖 '?' 말풍선에 두어 접근 이름에 섞이지 않고 aria-describedby로 한 번만 읽힘
function CheckOption({ label, checked, onChange, help, helpId }) {
    return (
        <div className="flex min-w-0 items-center">
            <label className="flex min-h-11 min-w-0 cursor-pointer items-center gap-2 text-body text-mb-text">
                <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => onChange(event.target.checked)}
                    aria-describedby={help ? helpId : undefined}
                    className="peer sr-only"
                />
                <span
                    aria-hidden="true"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-mb-input-border bg-mb-surface-2 text-white transition-colors peer-checked:border-mb-accent peer-checked:bg-mb-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-mb-accent"
                >
                    <Check className={`h-4 w-4 ${checked ? '' : 'invisible'}`} strokeWidth={3} />
                </span>
                <span className="min-w-0">{label}</span>
            </label>
            {help && <HelpTip id={helpId} label={label} text={help} />}
        </div>
    )
}

// 새 리스트와 기존 리스트 편집이 한 화면. 주소가 바뀌면 상태를 새로 시작하도록 key 사용.
export default function ListEditorPage() {
    const { listId } = useParams()
    return <ListEditor key={listId ?? 'new'} listId={listId} />
}

function ListEditor({ listId }) {
    const { user } = useAuth()
    const toast = useToast()
    useDocumentTitle(listId ? '리스트 편집' : '리스트 만들기')

    const [loadState, setLoadState] = useState(listId ? 'loading' : 'ready')
    const [loadKey, setLoadKey] = useState(0)
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const [options, setOptions] = useState(EMPTY_OPTIONS)
    // { file, url, path } 또는 null. 기존 배너 경로와 달라지면 미저장 상태로 판정
    const [banner, setBanner] = useState(null)
    const [initialBannerPath, setInitialBannerPath] = useState(null)
    const [items, setItems] = useState([])
    const [baseline, setBaseline] = useState(EMPTY_SIGNATURE)
    // 새 리스트를 만든 뒤 항목 담기에서 실패해도 다시 저장할 때 같은 리스트를 이어서 씀
    const [createdId, setCreatedId] = useState(null)
    const [saved, setSaved] = useState(false)
    const [status, setStatus] = useState('idle')
    const [attempted, setAttempted] = useState(false)
    const [submitError, setSubmitError] = useState('')
    const [pickerOpen, setPickerOpen] = useState(false)
    const [announcement, setAnnouncement] = useState('')
    const [dragIndex, setDragIndex] = useState(null)
    const [dropIndex, setDropIndex] = useState(null)
    const [rankEdit, setRankEdit] = useState(null)
    const [openNotes, setOpenNotes] = useState(() => new Set())
    const [saveProgress, setSaveProgress] = useState(null)
    const dragArmedUidRef = useRef(null)
    const [focusRequest, setFocusRequest] = useState(null)

    const titleRef = useRef(null)
    const listRef = useRef(null)
    const addButtonRef = useRef(null)
    const uidRef = useRef(0)
    const holdTimerRef = useRef(null)
    useEffect(() => () => clearTimeout(holdTimerRef.current), [])

    const targetId = listId ?? createdId
    const bannerChanged = mediaEnabled && (Boolean(banner?.file) || (banner?.path ?? null) !== initialBannerPath)
    const dirty = loadState === 'ready' && !saved && (bannerChanged || signatureOf(title, description, options, items) !== baseline)
    const setOption = (name) => (value) => setOptions((prev) => ({ ...prev, [name]: value }))
    const { ranked } = options
    const { pending, confirmLeave, stay, leave } = useUnsavedGuard(dirty)

    useEffect(() => {
        if (!listId) return undefined
        let cancelled = false
        api.get(`/api/lists/${listId}`)
            .then((res) => {
                if (cancelled) return
                const data = res.data
                if (!user?.username || user.username !== data.owner.username) {
                    setLoadState('forbidden')
                    return
                }
                const loaded = data.items.map((item) => ({
                    uid: `i${item.itemId}`,
                    itemId: item.itemId,
                    type: item.type,
                    itunesId: item.itunesId,
                    title: item.title,
                    artist: item.artist,
                    imageUrl: item.imageUrl,
                    artistImage: item.artistImage,
                    note: item.note || '',
                }))
                const loadedOptions = { ranked: data.ranked, private: data.private, pinned: data.pinned }
                const loadedBannerPath = data.bannerPath || null
                const loadedBannerUrl = mediaUrl(loadedBannerPath)
                setTitle(data.title)
                setDescription(data.description || '')
                setOptions(loadedOptions)
                setInitialBannerPath(loadedBannerPath)
                setBanner(loadedBannerUrl ? { file: null, url: loadedBannerUrl, path: loadedBannerPath } : null)
                setItems(loaded)
                setBaseline(signatureOf(data.title, data.description || '', loadedOptions, loaded))
                setLoadState('ready')
            })
            .catch((error) => {
                if (cancelled) return
                logError('리스트를 불러오지 못했습니다.', error)
                setLoadState(error.response?.status === 404 ? 'notfound' : 'failed')
            })
        return () => { cancelled = true }
    }, [listId, user?.username, loadKey])

    // 위치를 바꾼 뒤에도 키보드 초점이 같은 항목에 남도록 렌더 후 복원
    useEffect(() => {
        if (!focusRequest) return
        const root = listRef.current
        const find = (part) => root?.querySelector(`[data-uid="${focusRequest.uid}"][data-part="${part}"]`)
        const target = [find(focusRequest.part), find(focusRequest.fallback)].find((el) => el && !el.disabled)
        if (target) target.focus()
        else addButtonRef.current?.focus()
    }, [focusRequest])

    // 남긴 항목은 순서·메모를 그대로 두고 새로 고른 항목은 고른 순서대로 뒤에 붙임
    const handlePickDone = (selection) => {
        const selectedKeys = new Set(selection.map(itemKey))
        const kept = items.filter((item) => selectedKeys.has(itemKey(item)))
        const keptKeys = new Set(kept.map(itemKey))
        const added = selection.filter((entry) => !keptKeys.has(itemKey(entry))).map((entry) => {
            uidRef.current += 1
            return { ...entry, uid: `n${uidRef.current}`, itemId: null, note: '' }
        })
        const removedCount = items.length - kept.length
        if (added.length === 0 && removedCount === 0) return
        setItems(kept.concat(added))
        setAnnouncement([
            added.length > 0 && `${added.length}개 담음`,
            removedCount > 0 && `${removedCount}개 뺌`,
            `모두 ${kept.length + added.length}개`,
        ].filter(Boolean).join(', '))
    }

    const reorder = (fromIndex, toIndex) => {
        const clamped = Math.max(0, Math.min(toIndex, items.length - 1))
        if (fromIndex === clamped || fromIndex < 0 || fromIndex >= items.length) return
        const moved = items[fromIndex]
        setItems((prev) => {
            const next = prev.slice()
            next.splice(fromIndex, 1)
            next.splice(clamped, 0, moved)
            return next
        })
        setAnnouncement(`${moved.title} ${clamped + 1}번째로 이동`)
    }

    const commitRankJump = (fromIndex) => {
        if (!rankEdit) return
        const parsed = Number.parseInt(rankEdit.value, 10)
        setRankEdit(null)
        if (Number.isInteger(parsed)) reorder(fromIndex, parsed - 1)
    }

    const move = (index, delta) => {
        const target = index + delta
        if (target < 0 || target >= items.length) return
        const moved = items[index]
        setItems((prev) => {
            const next = prev.slice()
            next.splice(index, 1)
            next.splice(target, 0, moved)
            return next
        })
        const towardTop = delta < 0
        const atEdge = towardTop ? target === 0 : target === items.length - 1
        setFocusRequest({
            uid: moved.uid,
            part: towardTop ? 'up' : 'down',
            fallback: atEdge ? (towardTop ? 'down' : 'up') : 'remove',
        })
        setAnnouncement(`${moved.title} ${target + 1}번째로 이동`)
    }

    const remove = (index) => {
        const removed = items[index]
        const neighbor = items[index + 1] || items[index - 1]
        setItems((prev) => prev.filter((item) => item.uid !== removed.uid))
        setFocusRequest(neighbor ? { uid: neighbor.uid, part: 'remove', fallback: 'up' } : { uid: '', part: 'none', fallback: 'none' })
        setAnnouncement(`${removed.title} 뺌, 모두 ${items.length - 1}개`)
    }

    const updateNote = (uid, note) => {
        setItems((prev) => prev.map((item) => (item.uid === uid ? { ...item, note } : item)))
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        if (status !== 'idle' || items.length === 0) return
        if (!title.trim()) {
            setAttempted(true)
            titleRef.current?.focus()
            kick(titleRef.current)
            return
        }
        setStatus('loading')
        setSubmitError('')

        let id = targetId
        const createdNow = !id
        try {
            const body = { title: title.trim(), description: description.trim(), ...options }
            if (id) {
                await api.put(`/api/lists/${id}`, body)
            } else {
                const res = await api.post('/api/lists', body)
                id = res.data.id
                setCreatedId(id)
            }

            const added = items.filter((entry) => !entry.itemId)
            const newCount = added.length
            const addedIds = new Map()
            let addedDone = 0
            if (newCount > 1) setSaveProgress({ done: 0, total: newCount })
            await runLimited(added.map((item) => async () => {
                const res = await api.post(`/api/lists/${id}/items`, { type: item.type, itunesId: item.itunesId, note: item.note.trim() || null })
                const { itemId } = res.data
                addedIds.set(item.uid, itemId)
                addedDone += 1
                if (newCount > 1) setSaveProgress({ done: addedDone, total: newCount })
                setItems((prev) => prev.map((entry) => (entry.uid === item.uid ? { ...entry, itemId } : entry)))
            }), ADD_CONCURRENCY)
            // 추가가 끝난 순서와 상관없이 화면 순서대로 보냄
            const order = items.map((item) => ({ itemId: item.itemId ?? addedIds.get(item.uid), note: item.note.trim() || null }))
            if (!createdNow || order.length > 0) {
                await api.put(`/api/lists/${id}/items`, order)
            }

            if (mediaEnabled) {
                if (banner?.file) {
                    const blob = await prepareBannerBlob(banner.file)
                    const form = new FormData()
                    form.append('file', blob, 'banner.jpg')
                    const bannerRes = await api.put(`/api/lists/${id}/banner`, form, {
                        headers: { 'Content-Type': 'multipart/form-data' },
                    })
                    const uploadedPath = bannerRes.data?.bannerPath || null
                    setInitialBannerPath(uploadedPath)
                    setBanner(uploadedPath ? { file: null, url: mediaUrl(uploadedPath), path: uploadedPath } : null)
                } else if (initialBannerPath && !banner) {
                    await api.delete(`/api/lists/${id}/banner`)
                    setInitialBannerPath(null)
                }
            }

            setSaveProgress(null)
            setSaved(true)
            setStatus('done')
            holdTimerRef.current = setTimeout(() => {
                toast('리스트를 저장했습니다.')
                leave(`/lists/${id}`)
            }, DONE_HOLD_MS)
        } catch (error) {
            logError('리스트를 저장하지 못했습니다.', error)
            const reason = error.response?.data?.message || '리스트를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
            setSubmitError(createdNow && id ? `${reason} 리스트는 만들어졌으니 저장을 다시 누르면 이어서 반영합니다.` : reason)
            setSaveProgress(null)
            setStatus('idle')
        }
    }

    const backTo = listId ? `/lists/${listId}` : '/lists'

    if (loadState === 'loading') {
        return (
            <div className={`${SHELL} pt-8`} aria-busy="true">
                <Skeleton height={36} width="40%" />
                <Skeleton height={200} borderRadius={8} className="mt-6" />
                <Skeleton height={64} borderRadius={8} className="mt-4" count={3} />
            </div>
        )
    }

    if (loadState !== 'ready') {
        const failed = loadState === 'failed'
        const forbidden = loadState === 'forbidden'
        return (
            <div className={`${SHELL} pt-10`}>
                <EmptyState
                    titleAs="h1"
                    role={failed ? 'alert' : undefined}
                    title={failed ? '리스트를 불러오지 못했습니다' : forbidden ? '내 리스트만 편집할 수 있습니다' : '리스트를 찾을 수 없습니다'}
                    description={failed ? '네트워크 상태를 확인하고 다시 시도해 주세요.' : forbidden ? '다른 사람의 리스트는 볼 수만 있습니다.' : '삭제되었거나 주소가 잘못되었을 수 있습니다.'}
                    actionLabel={failed ? '다시 시도' : forbidden ? '리스트 보기' : '리스트 둘러보기'}
                    actionTo={failed ? undefined : forbidden ? `/lists/${listId}` : '/lists'}
                    onAction={failed ? () => { setLoadState('loading'); setLoadKey((key) => key + 1) } : undefined}
                />
            </div>
        )
    }

    const titleError = attempted && !title.trim() ? '제목을 입력해 주세요.' : ''
    const empty = items.length === 0
    const submitLabel = empty ? '음악을 담아 주세요' : listId ? '저장' : '리스트 만들기'
    const loadingLabel = saveProgress ? `저장 중 (${saveProgress.done}/${saveProgress.total})` : '저장 중'
    const openNote = (uid) => {
        setOpenNotes((prev) => {
            const next = new Set(prev)
            next.add(uid)
            return next
        })
        window.requestAnimationFrame(() => document.getElementById(`note-${uid}`)?.focus())
    }

    return (
        <div className={`${SHELL} pt-0 lg:pt-4`}>
            {/* 모바일(<lg)에서는 항목이 길어도 언제든 저장할 수 있도록 상단 고정 막대 제공 */}
            <div data-scroll-inset="list-bar" className="sticky top-16 z-30 -mx-4 mb-3 flex items-center justify-between gap-2 border-b border-mb-border bg-mb-bg px-4 py-2 lg:hidden">
                <BackButton to={backTo} label={listId ? '리스트로 돌아가기' : '리스트'} />
                <SubmitButton
                    form="list-editor-form"
                    size="sm"
                    status={status}
                    label={listId ? '저장' : '만들기'}
                    loadingLabel={loadingLabel}
                    doneLabel="저장됨"
                    disabled={status !== 'idle' || empty}
                    className={empty ? 'disabled:!opacity-50' : ''}
                />
            </div>

            {/* 돌아가기 단추의 44px 눌림 영역 아래 여백만큼 제목을 당겨 위쪽이 비어 보이지 않게 함 */}
            <div className="hidden lg:block">
                <BackButton to={backTo} label={listId ? '리스트로 돌아가기' : '리스트'} />
            </div>
            <h1 className="text-headline font-bold leading-tight text-mb-text">{listId ? '리스트 편집' : '리스트 만들기'}</h1>

            <form id="list-editor-form" onSubmit={handleSubmit} noValidate className="mt-6 grid grid-cols-1 gap-y-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-x-6">
                <section aria-labelledby="list-items-title" className="min-w-0">
                    <h2 id="list-items-title" className="text-xl font-semibold text-mb-text">
                        음악 <span className="text-base font-normal text-mb-text-2">{items.length}/{MAX_ITEMS}</span>
                    </h2>
                    <button
                        type="button"
                        ref={addButtonRef}
                        onClick={() => setPickerOpen(true)}
                        aria-haspopup="dialog"
                        className="mt-3 flex h-12 w-full items-center gap-3 rounded-lg border border-mb-input-border bg-mb-surface px-3 text-left text-body text-mb-text-2 transition-colors hover:border-mb-text-2 hover:bg-mb-surface-2"
                    >
                        <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
                        이 리스트에 음악 담기…
                    </button>

                    <p className="sr-only" role="status">{announcement}</p>

                    {empty ? (
                        <div className="mt-3 rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-14 text-center">
                            <p className="text-mb-text">리스트가 비어 있습니다.</p>
                            <p className="mt-1 text-sm text-mb-text-2">위 검색창에서 앨범이나 곡을 찾아 여러 개를 한 번에 담을 수 있습니다.</p>
                        </div>
                    ) : (
                        <Card padded={false} className="mt-3 overflow-hidden">
                            <ol ref={listRef} className="divide-y divide-mb-border">
                                {items.map((item, index) => {
                                    const dragging = dragIndex === index
                                    const dropAbove = dragIndex !== null && dropIndex === index && dragIndex > index
                                    const dropBelow = dragIndex !== null && dropIndex === index && dragIndex < index
                                    const editingRank = rankEdit?.uid === item.uid
                                    return (
                                        <li
                                            key={item.uid}
                                            draggable={items.length > 1}
                                            onDragStart={(event) => {
                                                // 메모 입력칸 텍스트 선택과 겹치지 않도록 드래그 핸들에서만 시작
                                                if (dragArmedUidRef.current !== item.uid) {
                                                    event.preventDefault()
                                                    return
                                                }
                                                event.dataTransfer.effectAllowed = 'move'
                                                event.dataTransfer.setData('text/plain', item.uid)
                                                setDragIndex(index)
                                                setDropIndex(index)
                                            }}
                                            onDragOver={(event) => {
                                                if (dragIndex === null) return
                                                event.preventDefault()
                                                event.dataTransfer.dropEffect = 'move'
                                                if (dropIndex !== index) setDropIndex(index)
                                            }}
                                            onDrop={(event) => {
                                                event.preventDefault()
                                                if (dragIndex !== null && dragIndex !== index) reorder(dragIndex, index)
                                                setDragIndex(null)
                                                setDropIndex(null)
                                                dragArmedUidRef.current = null
                                            }}
                                            onDragEnd={() => {
                                                setDragIndex(null)
                                                setDropIndex(null)
                                                dragArmedUidRef.current = null
                                            }}
                                            className={`grid items-center gap-x-2.5 gap-y-1 px-3 py-3 transition-opacity sm:gap-x-3 sm:px-4 ${ranked ? 'grid-cols-[2.75rem_auto_minmax(0,1fr)] sm:grid-cols-[2.75rem_auto_minmax(0,1fr)_auto] [@media(hover:hover)]:grid-cols-[auto_2.75rem_auto_minmax(0,1fr)] [@media(hover:hover)]:sm:grid-cols-[auto_2.75rem_auto_minmax(0,1fr)_auto]' : 'grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto] [@media(hover:hover)]:grid-cols-[auto_auto_minmax(0,1fr)] [@media(hover:hover)]:sm:grid-cols-[auto_auto_minmax(0,1fr)_auto]'} ${dragging ? 'opacity-45' : ''} ${dropAbove ? '!border-t-2 !border-t-mb-accent' : ''} ${dropBelow ? 'border-b-2 border-b-mb-accent' : ''}`}
                                        >
                                            {items.length > 1 ? (
                                                <span
                                                    aria-hidden="true"
                                                    title="끌어서 순서 바꾸기"
                                                    onPointerDown={() => { dragArmedUidRef.current = item.uid }}
                                                    onPointerUp={() => { dragArmedUidRef.current = null }}
                                                    className="hidden h-11 w-6 cursor-grab items-center justify-center rounded text-mb-text-2 hover:text-mb-text active:cursor-grabbing [@media(hover:hover)]:flex"
                                                >
                                                    <GripVertical className="h-4 w-4" />
                                                </span>
                                            ) : <span className="hidden w-0 [@media(hover:hover)]:block" aria-hidden="true" />}

                                            {ranked && (
                                                editingRank ? (
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        max={items.length}
                                                        autoFocus
                                                        aria-label={`${item.title} 순위 번호 입력`}
                                                        value={rankEdit.value}
                                                        onChange={(event) => setRankEdit({ uid: item.uid, value: event.target.value })}
                                                        onBlur={() => commitRankJump(index)}
                                                        onKeyDown={(event) => {
                                                            if (event.key === 'Enter') {
                                                                event.preventDefault()
                                                                commitRankJump(index)
                                                            } else if (event.key === 'Escape') {
                                                                event.preventDefault()
                                                                setRankEdit(null)
                                                            }
                                                        }}
                                                        className="h-11 w-11 rounded-md border border-mb-accent bg-mb-surface text-center text-base font-bold tabular-nums text-mb-text [appearance:textfield] md:text-body [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                                    />
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={items.length <= 1}
                                                        onClick={() => setRankEdit({ uid: item.uid, value: String(index + 1) })}
                                                        title="눌러서 순위 번호로 이동"
                                                        aria-label={`${item.title} ${index + 1}위, 눌러서 순위 바꾸기`}
                                                        className="flex h-11 w-11 items-center justify-center rounded-md text-lg font-bold tabular-nums text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-accent-text disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-mb-text-2"
                                                    >
                                                        {index + 1}
                                                    </button>
                                                )
                                            )}
                                            <SubjectArt shape={item.type === 'ARTIST' ? 'round' : 'square'} name={item.title} photo={item.artistImage} src={item.imageUrl} size={48} />
                                            <div className="min-w-0">
                                                <p className="truncate font-semibold text-mb-text">{item.title}</p>
                                                <p className="truncate text-sm text-mb-text-2">{[TYPE_LABEL[item.type], item.artist].filter(Boolean).join(' · ')}</p>
                                            </div>
                                            <div className="col-span-full flex items-center justify-end sm:col-span-1">
                                                <button
                                                    type="button"
                                                    data-uid={item.uid}
                                                    data-part="up"
                                                    className={ICON_BUTTON}
                                                    disabled={index === 0}
                                                    onClick={() => move(index, -1)}
                                                    aria-label={`${item.title} 위로 옮기기`}
                                                >
                                                    <ArrowUp className="h-5 w-5" aria-hidden="true" />
                                                </button>
                                                <button
                                                    type="button"
                                                    data-uid={item.uid}
                                                    data-part="down"
                                                    className={ICON_BUTTON}
                                                    disabled={index === items.length - 1}
                                                    onClick={() => move(index, 1)}
                                                    aria-label={`${item.title} 아래로 옮기기`}
                                                >
                                                    <ArrowDown className="h-5 w-5" aria-hidden="true" />
                                                </button>
                                                <button
                                                    type="button"
                                                    data-uid={item.uid}
                                                    data-part="remove"
                                                    className={ICON_BUTTON}
                                                    onClick={() => remove(index)}
                                                    aria-label={`${item.title} 빼기`}
                                                >
                                                    <X className="h-5 w-5" aria-hidden="true" />
                                                </button>
                                            </div>
                                            <div className="col-span-full">
                                                {!(item.note.trim() || openNotes.has(item.uid)) && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openNote(item.uid)}
                                                        className="relative inline-flex h-9 items-center rounded px-1 text-sm text-mb-text-2 hover:text-mb-text before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] sm:hidden"
                                                    >
                                                        + 한 줄 메모 추가
                                                    </button>
                                                )}
                                                <div className={item.note.trim() || openNotes.has(item.uid) ? '' : 'hidden sm:block'}>
                                                    <label htmlFor={`note-${item.uid}`} className="sr-only">{item.title} 메모</label>
                                                    <textarea
                                                        id={`note-${item.uid}`}
                                                        value={item.note}
                                                        maxLength={MAX_NOTE}
                                                        rows={2}
                                                        onChange={(event) => updateNote(item.uid, event.target.value)}
                                                        placeholder="한 줄 메모 (선택)"
                                                        className={`${FIELD} resize-none`}
                                                    />
                                                    {item.note.length >= MAX_NOTE - 50 && (
                                                        <p className="mt-1 text-right text-sm text-mb-text-2">{item.note.length}/{MAX_NOTE}</p>
                                                    )}
                                                </div>
                                            </div>
                                        </li>
                                    )
                                })}
                            </ol>
                        </Card>
                    )}
                </section>

                {/* 높이가 낮은 화면에서 고정하면 아래 저장 버튼이 목록 끝까지 가려져 화면 높이 840px 이상에서만 고정 */}
                <section aria-labelledby="list-info-title" className="lg:top-24 lg:self-start lg:[@media(min-height:840px)]:sticky">
                    <h2 id="list-info-title" className="text-xl font-semibold text-mb-text">정보</h2>

                    {/* 왼쪽 '음악' 검색칸과 같은 높이에서 시작하는 흰 카드 한 장: 배너 → 설정 → 제목·설명 → 저장 */}
                    <div className="mt-3 rounded-lg border border-mb-border/80 bg-mb-surface p-5">
                        {mediaEnabled && <ListBannerPicker value={banner} onChange={setBanner} />}

                        <fieldset className={`relative ${mediaEnabled ? 'mt-3' : ''}`}>
                            <legend className="sr-only">설정</legend>
                            {/* 400px 이상에서는 두 설정을 한 줄에 두고, 360px 좁은 모바일에서는 한 열로 정렬 */}
                            <div className="grid grid-cols-1 gap-x-2 min-[400px]:grid-cols-[minmax(0,1fr)_auto]">
                                <CheckOption
                                    label="비공개 리스트"
                                    checked={options.private}
                                    onChange={setOption('private')}
                                    help="켜면 나만 볼 수 있고 다른 사람의 탐색·피드·프로필에는 나오지 않습니다."
                                    helpId="list-private-help"
                                />
                                <CheckOption
                                    label="내 프로필에 고정"
                                    checked={options.pinned}
                                    onChange={setOption('pinned')}
                                    help="프로필 리스트 탭 맨 앞에 놓입니다. 최대 3개까지 고정할 수 있습니다."
                                    helpId="list-pinned-help"
                                />
                            </div>
                            <CheckOption
                                label="리스트에 순위 표시"
                                checked={ranked}
                                onChange={setOption('ranked')}
                                help="켜면 항목에 1, 2, 3… 번호가 붙고 순서가 순위가 됩니다."
                                helpId="list-ranked-help"
                            />
                        </fieldset>

                        <div className="mt-3">
                            <label htmlFor="list-title" className="mb-1 block text-sm font-semibold text-mb-text-2">제목 <span aria-hidden="true">*</span></label>
                            <input
                                id="list-title"
                                ref={titleRef}
                                type="text"
                                value={title}
                                maxLength={MAX_TITLE}
                                onChange={(event) => setTitle(event.target.value)}
                                placeholder="리스트 제목"
                                aria-required="true"
                                aria-invalid={titleError ? true : undefined}
                                aria-describedby={titleError ? 'list-title-error' : undefined}
                                autoComplete="off"
                                className={`${SOFT_FIELD} h-12`}
                            />
                            <ErrorNotice id="list-title-error" className="mt-1">{titleError}</ErrorNotice>
                        </div>
                        <div className="mt-3">
                            <label htmlFor="list-description" className="mb-1 block text-sm font-semibold text-mb-text-2">설명 (선택)</label>
                            <textarea
                                id="list-description"
                                value={description}
                                maxLength={MAX_DESCRIPTION}
                                onChange={(event) => setDescription(event.target.value)}
                                placeholder="설명을 적어 보세요…"
                                aria-describedby="list-description-count"
                                className={`${SOFT_FIELD} h-40 resize-y py-2.5`}
                            />
                            <p id="list-description-count" className="mt-1 text-right text-sm text-mb-text-2">
                                {description.length}/{MAX_DESCRIPTION}
                            </p>
                        </div>

                        <ErrorNotice className="mt-3">{submitError}</ErrorNotice>
                        <SubmitButton
                            status={status}
                            label={submitLabel}
                            loadingLabel={loadingLabel}
                            doneLabel="저장됨"
                            disabled={status !== 'idle' || empty}
                            className={`mt-3 w-full ${empty ? 'disabled:!opacity-50' : ''}`}
                        />
                    </div>
                </section>
            </form>

            {pickerOpen && (
                <ListMusicPicker
                    initial={items}
                    max={MAX_ITEMS}
                    onDone={handlePickDone}
                    onClose={() => setPickerOpen(false)}
                />
            )}
            {pending && <UnsavedDialog onStay={stay} onLeave={confirmLeave} />}
        </div>
    )
}

