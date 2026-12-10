import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Clock, ListMinus } from 'lucide-react'
import { DIG_SAVED_PAGE_SIZE, saveDigFeedback } from '../../api/dig'
import { addListenLater, removeListenLater } from '../../api/listens'
import { useToast } from '../../context/toastState'
import { usePagedList } from '../../hooks/usePagedList'
import { logError } from '../../utils/logError'
import PreviewButton from '../review/PreviewButton'
import { Button, CoverArt, EmptyState, ErrorNotice, Skeleton } from '../ui'

const songKey = (item) => item.song.itunesTrackId

function DigSavedRow({ item, removing, onRemove }) {
    const { song } = item
    const toast = useToast()
    const [inListenLater, setInListenLater] = useState(item.inListenLater)
    const [pending, setPending] = useState(false)

    const toggleListenLater = async () => {
        if (pending) return
        setPending(true)
        try {
            if (inListenLater) {
                await removeListenLater('song', song.itunesTrackId)
                setInListenLater(false)
                toast('나중에 듣기에서 뺐습니다.')
            } else {
                await addListenLater('song', song.itunesTrackId)
                setInListenLater(true)
                toast('나중에 듣기에도 담았습니다.', { action: { label: '나중에 듣기 보기', to: '/profile', state: { tab: 'listenLater' } } })
            }
        } catch (error) {
            logError('나중에 듣기를 바꾸지 못했습니다.', error)
            toast(error.response?.data?.message || '나중에 듣기를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        } finally {
            setPending(false)
        }
    }

    return (
        <li className="flex items-start gap-3 px-4 py-3">
            <CoverArt src={song.imageUrl} alt="" size={48} />
            <div className="min-w-0 flex-1">
                <Link to={`/songs/${song.itunesTrackId}`} className="block truncate font-semibold text-mb-text hover:underline">{song.title}</Link>
                <p className="truncate text-sm text-mb-text-2">{song.artist}</p>
                <div className="-ml-3 mt-1 flex flex-wrap items-center">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={toggleListenLater}
                        loading={pending}
                        aria-pressed={inListenLater}
                        aria-label={`${song.title} 나중에 듣기`}
                        className={inListenLater ? '!text-mb-accent-text' : ''}
                    >
                        {!pending && (inListenLater
                            ? <Check className="h-4 w-4" aria-hidden="true" />
                            : <Clock className="h-4 w-4" aria-hidden="true" />)}
                        나중에 듣기
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onRemove(item)}
                        loading={removing}
                        data-dig-remove
                        aria-label={`${song.title} 담은 곡에서 빼기`}
                    >
                        {!removing && <ListMinus className="h-4 w-4" aria-hidden="true" />}
                        빼기
                    </Button>
                </div>
            </div>
            <PreviewButton
                target={{ key: `SONG:${song.itunesTrackId}`, url: `/api/music/previews/songs/${song.itunesTrackId}` }}
                title={song.title}
                className="mt-1"
            />
        </li>
    )
}

// 디깅에서 담은 곡. 빼면 넘기기로 바뀌어 90일 동안 디깅 카드로 다시 나오지 않음
export default function DigSavedList() {
    const list = usePagedList('/api/dig/saved', DIG_SAVED_PAGE_SIZE)
    const toast = useToast()
    const [removingKey, setRemovingKey] = useState(null)
    const rootRef = useRef(null)
    const focusIndexRef = useRef(null)

    // 뺀 행이 사라지며 포커스가 body로 빠졌을 때만 같은 자리의 다음 [빼기], 목록이 비면 빈 상태 버튼으로 이동
    useEffect(() => {
        const index = focusIndexRef.current
        if (index === null) return
        focusIndexRef.current = null
        if (document.activeElement && document.activeElement !== document.body) return
        const root = rootRef.current
        const removes = root?.querySelectorAll('[data-dig-remove]') ?? []
        const target = removes.length ? removes[Math.min(index, removes.length - 1)] : root?.querySelector('a, button')
        target?.focus()
    }, [list.items])

    const restore = async (item, position) => {
        try {
            await saveDigFeedback(songKey(item), { action: 'SAVE', source: null })
            list.mutate((items) => {
                if (items.some((entry) => songKey(entry) === songKey(item))) return items
                const next = [...items]
                next.splice(Math.min(position, next.length), 0, item)
                return next
            })
            toast('담은 곡으로 되돌렸습니다.')
        } catch (error) {
            logError('담은 곡을 되돌리지 못했습니다.', error)
            toast('되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        }
    }

    const remove = async (item) => {
        if (removingKey !== null) return
        const position = list.items.findIndex((entry) => songKey(entry) === songKey(item))
        setRemovingKey(songKey(item))
        try {
            await saveDigFeedback(songKey(item), { action: 'SKIP', source: null })
            focusIndexRef.current = position
            list.mutate((items) => items.filter((entry) => songKey(entry) !== songKey(item)))
            toast('담은 곡에서 뺐습니다. 90일 동안 디깅에 다시 나오지 않습니다.', { action: { label: '되돌리기', onClick: () => restore(item, position) } })
        } catch (error) {
            logError('담은 곡에서 빼지 못했습니다.', error)
            toast('담은 곡에서 빼지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        } finally {
            setRemovingKey(null)
        }
    }

    if (list.loading && list.items.length === 0) {
        return (
            <div className="rounded-lg border border-mb-border/80 bg-mb-surface" aria-busy="true">
                {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="flex items-center gap-3 border-b border-mb-border/60 px-4 py-3 last:border-b-0">
                        <Skeleton width={48} height={48} borderRadius={4} />
                        <div className="flex-1">
                            <Skeleton width="60%" />
                            <Skeleton width="35%" />
                        </div>
                    </div>
                ))}
            </div>
        )
    }

    if (list.error && list.items.length === 0) {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>담은 곡을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={list.reload}>다시 불러오기</Button>
            </div>
        )
    }

    if (list.items.length === 0) {
        return (
            <div ref={rootRef}>
                <EmptyState
                    title="아직 담은 곡이 없습니다"
                    description="디깅에서 마음에 드는 곡을 담으면 여기에 모입니다."
                    actionLabel="디깅 시작"
                    actionTo="/dig"
                />
            </div>
        )
    }

    return (
        <div ref={rootRef}>
            <ul className="divide-y divide-mb-border/60 rounded-lg border border-mb-border/80 bg-mb-surface">
                {list.items.map((item) => (
                    <DigSavedRow key={songKey(item)} item={item} removing={removingKey === songKey(item)} onRemove={remove} />
                ))}
            </ul>
            {list.error && (
                <div className="mt-4 flex items-center gap-2">
                    <ErrorNotice>목록을 더 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={list.loadMore}>다시 불러오기</Button>
                </div>
            )}
            {!list.last && !list.error && (
                <div className="mt-4 flex justify-center">
                    <Button variant="secondary" loading={list.loading} onClick={list.loadMore}>더 보기</Button>
                </div>
            )}
        </div>
    )
}
