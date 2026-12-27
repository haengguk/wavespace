import { useCallback, useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import api from '../../api/axios'
import { artistPhotoUrl } from '../../utils/commons'
import { coverAt } from '../../utils/coverUrl'
import { logError } from '../../utils/logError'
import { Button, DialogShell, ErrorNotice, Skeleton, SubjectArt, FIELD_CLASS } from '../ui'
import ListThumb from './ListThumb'

const MAX_TITLE = 100
const FIELD = `${FIELD_CLASS} py-2`

// 곡·앨범 상세와 아티스트 화면에서 여는 "리스트에 담기" 대화상자. 열 때마다 새로 마운트.
// 이미 담긴 리스트는 서버가 contains 로 알려 주며, 항목 삭제 API가 없어 여기서는 담기만 지원.
// target: { title, sub, cover(곡·앨범), photo(아티스트) }
export default function AddToListDialog({ type, itunesId, target, onClose }) {
    const isArtist = type === 'ARTIST'
    const targetImage = isArtist ? artistPhotoUrl(target.photo, 120) : target.cover
    const dialogRef = useRef(null)
    const titleInputRef = useRef(null)
    const openCreateRef = useRef(null)
    const restoreFocusRef = useRef(false)
    const [lists, setLists] = useState([])
    const [state, setState] = useState('loading')
    const [busyId, setBusyId] = useState(null)
    const [error, setError] = useState('')
    const [announcement, setAnnouncement] = useState('')
    const [creating, setCreating] = useState(false)
    const [newTitle, setNewTitle] = useState('')
    const [newPrivate, setNewPrivate] = useState(false)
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
        load()
    }, [load])

    useEffect(() => {
        if (creating && state === 'ready') titleInputRef.current?.focus()
        // 만들기를 마치면 입력칸이 사라지므로 초점을 "새 리스트 만들기" 단추로 되돌림
        if (!creating && restoreFocusRef.current) {
            restoreFocusRef.current = false
            openCreateRef.current?.focus()
        }
    }, [creating, state])

    const addTo = async (list) => {
        if (busyId || list.contains) return
        setBusyId(list.id)
        setError('')
        try {
            await api.post(`/api/lists/${list.id}/items`, { type, itunesId })
            setLists((prev) => prev.map((entry) => (entry.id === list.id ? {
                ...entry,
                contains: true,
                itemCount: entry.itemCount + 1,
                previewImages: [...(entry.previewImages ?? []), targetImage].filter(Boolean),
            } : entry)))
            setAnnouncement(`${list.title}에 담았습니다.`)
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
            const res = await api.post('/api/lists', { title, description: '', ranked: false, private: newPrivate })
            created = res.data
            await api.post(`/api/lists/${created.id}/items`, { type, itunesId })
            setLists((prev) => [{ id: created.id, title: created.title, ranked: false, private: newPrivate, itemCount: 1, contains: true, previewImages: targetImage ? [targetImage] : [] }, ...prev])
            setAnnouncement(`새 리스트 ${created.title}에 담았습니다.`)
            setNewTitle('')
            setNewPrivate(false)
            restoreFocusRef.current = true
            setCreating(false)
        } catch (err) {
            logError('새 리스트를 만들지 못했습니다.', err)
            const reason = err.response?.data?.message || '새 리스트를 만들지 못했습니다. 잠시 후 다시 시도해 주세요.'
            if (created) {
                // 리스트만 만들어지고 담기에서 실패. 목록에 올려 다시 담을 수 있게 둠.
                setLists((prev) => [{ id: created.id, title: created.title, ranked: false, private: newPrivate, itemCount: 0, contains: false, previewImages: [] }, ...prev])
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
        <DialogShell
            ref={dialogRef}
            variant="fullscreen"
            sizeClass="w-[min(480px,calc(100%-32px))]"
            onClose={onClose}
            aria-labelledby="add-to-list-title"
        >
            <div className="flex max-h-[min(560px,calc(100dvh-48px))] flex-col max-md:h-full max-md:max-h-none">
                <div className="flex items-center gap-3 pb-1 pl-5 pr-2 pt-4">
                    <SubjectArt shape={isArtist ? 'round' : 'square'} name={target.title} src={coverAt(target.cover, 200)} photo={target.photo} size={56} />
                    <div className="min-w-0 flex-1">
                        <h2 id="add-to-list-title" className="text-xl font-semibold">리스트에 담기</h2>
                        <p className="truncate text-sm text-mb-text-2">{[target.title, target.sub].filter(Boolean).join(' · ')}</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        aria-label="닫기"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                <div className="min-h-[160px] flex-1 overflow-y-auto pb-2" aria-busy={state === 'loading' || undefined}>
                    <ErrorNotice className="px-5 pt-2">{error}</ErrorNotice>
                    <p className="sr-only" role="status">{announcement}</p>

                    {state === 'loading' && (
                        <div className="pt-2" aria-hidden="true">
                            {Array.from({ length: 3 }, (_, i) => (
                                <div key={i} className="flex min-h-20 items-center gap-3 px-5 py-3">
                                    <Skeleton width={104} height={56} borderRadius={6} />
                                    <div className="min-w-0 flex-1">
                                        <Skeleton height={18} width="60%" />
                                        <Skeleton height={14} width="25%" />
                                    </div>
                                </div>
                            ))}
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
                                        className="flex min-h-20 w-full items-center gap-3 px-5 py-3 text-left enabled:hover:bg-mb-surface-2 enabled:hover:[--fan-gap:var(--mb-surface-2)] disabled:cursor-not-allowed"
                                    >
                                        <ListThumb bannerPath={list.bannerPath} covers={list.previewImages} />
                                        <span className={`min-w-0 flex-1 ${list.contains ? 'opacity-60' : ''}`}>
                                            <span className="line-clamp-2 font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{list.title}</span>
                                            <span className="mt-0.5 block truncate text-sm text-mb-text-2">{list.private ? '비공개 · ' : ''}{list.ranked ? '순위 · ' : ''}{list.itemCount}개</span>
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
                                {/* 만들자마자 공개되므로 그 자리에서 공개 범위를 고르게 함 */}
                                <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-body text-mb-text">
                                    <input
                                        type="checkbox"
                                        checked={newPrivate}
                                        onChange={(event) => setNewPrivate(event.target.checked)}
                                        aria-describedby="add-to-list-visibility"
                                        className="h-5 w-5 shrink-0 accent-mb-accent"
                                    />
                                    비공개로 만들기
                                </label>
                                <p id="add-to-list-visibility" className="text-sm text-mb-text-2">
                                    {newPrivate ? '나만 볼 수 있는 리스트로 만듭니다.' : '공개 리스트로 만들어 다른 사람의 탐색·피드·프로필에도 나옵니다.'}
                                </p>
                                {lists.length > 0 && (
                                    <Button variant="ghost" size="sm" className="mt-1 -ml-3" onClick={() => { restoreFocusRef.current = true; setCreating(false); setNewTitle(''); setNewPrivate(false) }}>취소</Button>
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
        </DialogShell>
    )
}
