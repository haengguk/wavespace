import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import api from '../../api/axios'
import { logError } from '../../utils/logError'
import { Button, ErrorNotice, Skeleton, FIELD_CLASS } from '../ui'

const CLOSE_MS = 150
const MAX_TITLE = 100
const FIELD = `${FIELD_CLASS} py-2`

// 곡·앨범 상세와 아티스트 화면에서 여는 "리스트에 추가" 대화상자. 열 때마다 새로 마운트.
// 이미 담긴 리스트는 서버가 contains 로 알려 주며, 항목 삭제 API가 없어 여기서는 담기만 지원.
export default function AddToListDialog({ type, itunesId, targetTitle, onClose }) {
    const dialogRef = useRef(null)
    const closeTimerRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const titleInputRef = useRef(null)
    const openCreateRef = useRef(null)
    const restoreFocusRef = useRef(false)
    const [closing, setClosing] = useState(false)
    const [lists, setLists] = useState([])
    const [state, setState] = useState('loading')
    const [busyId, setBusyId] = useState(null)
    const [error, setError] = useState('')
    const [announcement, setAnnouncement] = useState('')
    const [creating, setCreating] = useState(false)
    const [newTitle, setNewTitle] = useState('')
    const [createBusy, setCreateBusy] = useState(false)

    const load = useCallback(() => {
        setState('loading')
        api.get('/api/users/me/lists', { params: { type, itunesId } })
            .then((res) => {
                setLists(res.data)
                setCreating(res.data.length === 0)
                setState('ready')
            })
            .catch((err) => {
                logError('내 리스트를 불러오지 못했습니다.', err)
                setState('error')
            })
    }, [type, itunesId])

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        load()
        return () => clearTimeout(closeTimerRef.current)
    }, [load])

    useEffect(() => {
        if (creating && state === 'ready') titleInputRef.current?.focus()
        // 만들기를 마치면 입력칸이 사라지므로 초점을 "새 리스트 만들기" 단추로 되돌림
        if (!creating && restoreFocusRef.current) {
            restoreFocusRef.current = false
            openCreateRef.current?.focus()
        }
    }, [creating, state])

    const requestClose = () => {
        const dialog = dialogRef.current
        if (!dialog || closeTimerRef.current) return
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            dialog.close()
            return
        }
        setClosing(true)
        closeTimerRef.current = setTimeout(() => dialog.close(), CLOSE_MS)
    }

    const addTo = async (list) => {
        if (busyId || list.contains) return
        setBusyId(list.id)
        setError('')
        try {
            await api.post(`/api/lists/${list.id}/items`, { type, itunesId })
            setLists((prev) => prev.map((entry) => (entry.id === list.id ? { ...entry, contains: true, itemCount: entry.itemCount + 1 } : entry)))
            setAnnouncement(`${list.title}에 담았습니다`)
        } catch (err) {
            logError('리스트에 담지 못했습니다.', err)
            setError(err.response?.data?.message || '리스트에 담지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setBusyId(null)
        }
    }

    const createAndAdd = async (event) => {
        event.preventDefault()
        const title = newTitle.trim()
        if (!title || createBusy) return
        setCreateBusy(true)
        setError('')
        let created = null
        try {
            const res = await api.post('/api/lists', { title, description: '', ranked: false })
            created = res.data
            await api.post(`/api/lists/${created.id}/items`, { type, itunesId })
            setLists((prev) => [{ id: created.id, title: created.title, ranked: false, itemCount: 1, contains: true }, ...prev])
            setAnnouncement(`새 리스트 ${created.title}에 담았습니다`)
            setNewTitle('')
            restoreFocusRef.current = true
            setCreating(false)
        } catch (err) {
            logError('새 리스트를 만들지 못했습니다.', err)
            const reason = err.response?.data?.message || '새 리스트를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.'
            if (created) {
                // 리스트만 만들어지고 담기에서 실패. 목록에 올려 다시 담을 수 있게 둠.
                setLists((prev) => [{ id: created.id, title: created.title, ranked: false, itemCount: 0, contains: false }, ...prev])
                setNewTitle('')
                restoreFocusRef.current = true
                setCreating(false)
                setError(`리스트는 만들어졌지만 담지 못했습니다. 아래에서 다시 눌러 주세요. ${reason}`)
            } else {
                setError(reason)
            }
        } finally {
            setCreateBusy(false)
        }
    }

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onMouseDown={(event) => { pressedBackdrop.current = event.target === dialogRef.current }}
            onClick={(event) => {
                if (event.target === dialogRef.current && pressedBackdrop.current) requestClose()
            }}
            onCancel={(event) => {
                event.preventDefault()
                requestClose()
            }}
            aria-labelledby="add-to-list-title"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} w-[min(480px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40 max-md:m-0 max-md:h-full max-md:max-h-none max-md:w-full max-md:max-w-none max-md:rounded-none`}
        >
            <div className="flex max-h-[min(560px,calc(100dvh-48px))] flex-col max-md:h-full max-md:max-h-none">
                <div className="flex items-start justify-between gap-2 pl-5 pr-2 pt-3">
                    <div className="min-w-0 pt-1">
                        <h2 id="add-to-list-title" className="text-xl font-semibold">리스트에 추가</h2>
                        <p className="truncate text-sm text-mb-text-2">{targetTitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={requestClose}
                        aria-label="닫기"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="min-h-[160px] flex-1 overflow-y-auto pb-2" aria-busy={state === 'loading' || undefined}>
                    <ErrorNotice className="px-5 pt-2">{error}</ErrorNotice>
                    <p className="sr-only" role="status">{announcement}</p>

                    {state === 'loading' && (
                        <div className="space-y-3 px-4 py-4" aria-hidden="true">
                            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={44} borderRadius={4} />)}
                        </div>
                    )}
                    {state === 'error' && (
                        <div className="flex items-center gap-2 px-5 pt-4">
                            <ErrorNotice>내 리스트를 불러오지 못했습니다.</ErrorNotice>
                            <Button variant="ghost" className="h-11 px-3" onClick={load}>다시 시도</Button>
                        </div>
                    )}
                    {state === 'ready' && lists.length === 0 && (
                        <p className="px-5 py-8 text-center text-mb-text-2">아직 만든 리스트가 없습니다. 제목을 정하면 새 리스트에 바로 담습니다.</p>
                    )}
                    {state === 'ready' && lists.length > 0 && (
                        <ul className="pt-2">
                            {lists.map((list) => (
                                <li key={list.id}>
                                    <button
                                        type="button"
                                        disabled={list.contains || busyId !== null}
                                        onClick={() => addTo(list)}
                                        className="flex min-h-14 w-full items-center gap-3 px-5 py-2 text-left hover:bg-mb-surface-2 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                                    >
                                        <span className={`min-w-0 flex-1 ${list.contains ? 'opacity-60' : ''}`}>
                                            <span className="block truncate font-semibold text-mb-text">{list.title}</span>
                                            <span className="block truncate text-sm text-mb-text-2">{list.private ? '비공개 · ' : ''}{list.ranked ? '순위 · ' : ''}{list.itemCount}개</span>
                                        </span>
                                        <span className={`shrink-0 text-sm ${list.contains ? 'text-mb-text-2' : 'font-semibold text-mb-accent-text'}`}>
                                            {list.contains ? '담김' : busyId === list.id ? '담는 중' : '담기'}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {state === 'ready' && (
                    <div className="border-t border-mb-border px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                        {creating ? (
                            <form onSubmit={createAndAdd} noValidate>
                                <label htmlFor="add-to-list-new-title" className="mb-1 block text-sm font-semibold text-mb-text">새 리스트 제목</label>
                                <div className="flex flex-col gap-2 sm:flex-row">
                                    <input
                                        id="add-to-list-new-title"
                                        ref={titleInputRef}
                                        type="text"
                                        value={newTitle}
                                        maxLength={MAX_TITLE}
                                        onChange={(event) => setNewTitle(event.target.value)}
                                        placeholder="예: 새벽에 듣는 노래"
                                        autoComplete="off"
                                        className={`${FIELD} h-11 min-w-0 flex-1`}
                                    />
                                    <Button type="submit" loading={createBusy} disabled={!newTitle.trim()} className="w-full sm:w-auto">만들고 담기</Button>
                                </div>
                                {lists.length > 0 && (
                                    <Button variant="ghost" size="sm" className="mt-1 -ml-3" onClick={() => { restoreFocusRef.current = true; setCreating(false); setNewTitle('') }}>취소</Button>
                                )}
                            </form>
                        ) : (
                            <Button ref={openCreateRef} variant="secondary" className="w-full" onClick={() => setCreating(true)}>
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                새 리스트 만들기
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </dialog>
    )
}
