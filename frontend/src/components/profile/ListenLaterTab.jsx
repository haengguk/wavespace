import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, X } from 'lucide-react'
import { addListenLater, removeListenLater } from '../../api/listens'
import { useToast } from '../../context/toastState'
import { usePagedList } from '../../hooks/usePagedList'
import { coverAt } from '../../utils/coverUrl'
import { targetPath, targetSub } from '../../utils/listenTarget'
import { fadeItem, slideItems } from '../../utils/listMotion'
import { logError } from '../../utils/logError'
import { Button, CoverAction, CoverCard, EmptyState, ErrorNotice, SubjectArt } from '../ui'
import { PROFILE_COVER_GRID } from './profileLayout'
import { CoverTabSkeleton } from './ProfileSkeletons'

const PAGE_SIZE = 24
const entryKey = (target) => `${target.type}-${target.itunesId}`
const listKey = (item) => entryKey(item.target)

// 디깅에서 담은 곡은 이 목록이 아니라 디깅에 따로 모임
function DigSavedLink() {
    return (
        <p className="mb-4 flex justify-end">
            <Link to="/dig/saved" className="mb-more relative inline-flex items-center gap-0.5 text-sm font-medium text-mb-text-2 before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] hover:text-mb-text">
                디깅에서 담은 곡
                <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
            </Link>
        </p>
    )
}

// 나중에 듣기 커버 격자. 곡·앨범·아티스트가 섞여 있고 아티스트는 원형 사진. mine이면 빼기 단추를 보여 주고, 빼면 onRemoved를, 되돌리면 onRestored를 부름
export default function ListenLaterTab({ userId, mine = false, onRemoved, onRestored }) {
    const list = usePagedList(`/api/users/${userId}/listen-later`, PAGE_SIZE, listKey)
    const toast = useToast()
    const gridRef = useRef(null)
    const [removingKey, setRemovingKey] = useState(null)
    const [removeError, setRemoveError] = useState('')

    // 뺀 자리에 다시 넣음. 그사이 다른 경로로 이미 돌아왔으면 그대로 둠
    const restore = async (entry, position) => {
        const { target } = entry
        try {
            await addListenLater(target.type, target.itunesId)
            slideItems(gridRef.current, () => list.mutate((items) => {
                if (items.some((item) => entryKey(item.target) === entryKey(target))) return items
                const next = [...items]
                next.splice(Math.min(position, next.length), 0, entry)
                return next
            }))
            toast('나중에 듣기로 되돌렸습니다.')
            onRestored?.()
        } catch (error) {
            logError('나중에 듣기를 되돌리지 못했습니다.', error)
            toast('되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        }
    }

    const handleRemove = async (entry, cell) => {
        const { target } = entry
        const position = list.items.findIndex((item) => entryKey(item.target) === entryKey(target))
        setRemovingKey(entryKey(target))
        setRemoveError('')
        try {
            await removeListenLater(target.type, target.itunesId)
            await fadeItem(cell)
            slideItems(gridRef.current, () => list.mutate((items) => items.filter((item) => entryKey(item.target) !== entryKey(target))))
            toast('나중에 듣기에서 뺐습니다.', { action: { label: '되돌리기', onClick: () => restore(entry, position) } })
            onRemoved?.()
        } catch (error) {
            logError('나중에 듣기에서 빼지 못했습니다.', error)
            setRemoveError(error.response?.data?.message || '나중에 듣기에서 빼지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setRemovingKey(null)
        }
    }

    if (list.loading && list.items.length === 0) {
        return <CoverTabSkeleton />
    }

    if (list.error && list.items.length === 0) {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>나중에 듣기 목록을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={list.reload}>다시 시도</Button>
            </div>
        )
    }

    if (list.items.length === 0) {
        return mine ? (
            <div>
                <DigSavedLink />
                <EmptyState title="나중에 들을 음악이 없습니다" description="곡·앨범·아티스트 화면에서 나중에 듣기를 눌러 담아 보세요." actionLabel="음악 찾기" actionTo="/songs" />
            </div>
        ) : (
            <EmptyState title="나중에 들을 음악이 없습니다" description="아직 담아 둔 음악이 없는 사용자입니다." />
        )
    }

    return (
        <div>
            {mine && <DigSavedLink />}
            <ErrorNotice className="mb-3">{removeError}</ErrorNotice>
            <ul ref={gridRef} className={PROFILE_COVER_GRID}>
                {list.items.map((entry) => {
                    const { target } = entry
                    return (
                        <li key={entryKey(target)} className="min-w-0">
                            <CoverCard
                                to={targetPath(target)}
                                cover={coverAt(target.imageUrl, 300)}
                                art={target.type === 'ARTIST'
                                    ? <SubjectArt shape="round" name={target.title} photo={target.artistImage} className="w-full" />
                                    : undefined}
                                title={target.title}
                                artist={targetSub(target)}
                                action={mine && (
                                    <CoverAction
                                        icon={X}
                                        label={`${target.title} 나중에 듣기 해제`}
                                        tooltip="나중에 듣기 해제"
                                        loading={removingKey === entryKey(target)}
                                        onClick={(event) => handleRemove(entry, event.currentTarget.closest('li'))}
                                    />
                                )}
                            />
                        </li>
                    )
                })}
            </ul>

            {list.error && (
                <div className="mt-4 flex items-center gap-2">
                    <ErrorNotice>목록을 더 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={list.loadMore}>다시 시도</Button>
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
