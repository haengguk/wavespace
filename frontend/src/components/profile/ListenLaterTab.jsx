import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addListenLater, removeListenLater } from '../../api/listens'
import { useToast } from '../../context/toastState'
import { usePagedList } from '../../hooks/usePagedList'
import { targetPath, targetTypeLabel } from '../../utils/listenTarget'
import { logError } from '../../utils/logError'
import { Button, CoverCard, EmptyState, ErrorNotice, Skeleton, SubjectArt } from '../ui'

const PAGE_SIZE = 24
const GRID = 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'
const entryKey = (target) => `${target.type}-${target.itunesId}`

// 나중에 듣기 커버 그리드. 곡·앨범·아티스트가 섞여 있고 아티스트는 원형 사진. mine이면 빼기 버튼을 보여 주고, 빼면 onRemoved를 부름
export default function ListenLaterTab({ userId, mine = false, onRemoved }) {
    const list = usePagedList(`/api/users/${userId}/listen-later`, PAGE_SIZE)
    const toast = useToast()
    const [removingKey, setRemovingKey] = useState(null)
    const [removeError, setRemoveError] = useState('')

    // 뺀 자리에 다시 넣음. 그사이 다른 경로로 이미 돌아왔으면 그대로 둠
    const restore = async (entry, position) => {
        const { target } = entry
        try {
            await addListenLater(target.type, target.itunesId)
            list.mutate((items) => {
                if (items.some((item) => entryKey(item.target) === entryKey(target))) return items
                const next = [...items]
                next.splice(Math.min(position, next.length), 0, entry)
                return next
            })
            toast('나중에 듣기로 되돌렸습니다.')
        } catch (error) {
            logError('나중에 듣기를 되돌리지 못했습니다.', error)
            toast('되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.', { tone: 'error' })
        }
    }

    const handleRemove = async (entry) => {
        const { target } = entry
        const position = list.items.findIndex((item) => entryKey(item.target) === entryKey(target))
        setRemovingKey(entryKey(target))
        setRemoveError('')
        try {
            await removeListenLater(target.type, target.itunesId)
            list.mutate((items) => items.filter((item) => entryKey(item.target) !== entryKey(target)))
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
        return (
            <div className={GRID} aria-busy="true">
                {Array.from({ length: 4 }, (_, index) => (
                    <div key={index}>
                        <Skeleton height="auto" borderRadius={4} style={{ aspectRatio: '1 / 1' }} />
                        <Skeleton width="80%" className="mt-2" />
                        <Skeleton width="50%" />
                    </div>
                ))}
            </div>
        )
    }

    if (list.error && list.items.length === 0) {
        return (
            <div className="flex items-center gap-2">
                <ErrorNotice>나중에 듣기 목록을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={list.reload}>다시 불러오기</Button>
            </div>
        )
    }

    if (list.items.length === 0) {
        return mine ? (
            <div>
                <EmptyState title="나중에 들을 음악이 없습니다" description="곡·앨범·아티스트 화면에서 나중에 듣기를 눌러 담아 보세요." actionLabel="음악 찾기" actionTo="/songs" />
                <p className="mt-4 text-center text-sm text-mb-text-2">
                    디깅에서 담은 곡은 디깅의 <Link to="/dig/saved" className="font-semibold text-mb-accent-text hover:underline">담은 곡</Link> 탭에서 모아 볼 수 있습니다.
                </p>
            </div>
        ) : (
            <EmptyState title="나중에 들을 음악이 없습니다" description="아직 담아 둔 음악이 없는 사용자입니다." />
        )
    }

    return (
        <div>
            {mine && (
                <p className="mb-4 text-sm text-mb-text-2">
                    곡·앨범·아티스트 화면에서 담은 목록입니다. 디깅에서 담은 곡은 디깅의{' '}
                    <Link to="/dig/saved" className="font-semibold text-mb-accent-text hover:underline">담은 곡</Link> 탭에서 볼 수 있습니다.
                </p>
            )}
            <ErrorNotice className="mb-3">{removeError}</ErrorNotice>
            <ul className={GRID}>
                {list.items.map((entry) => {
                    const { target } = entry
                    return (
                        <li key={entryKey(target)} className="min-w-0">
                            <CoverCard
                                to={targetPath(target)}
                                cover={target.imageUrl?.replace('100x100', '300x300')}
                                art={target.type === 'ARTIST'
                                    ? <SubjectArt shape="round" name={target.title} photo={target.artistImage} className="w-full" />
                                    : undefined}
                                title={target.title}
                                artist={[targetTypeLabel(target), target.artist].filter(Boolean).join(' · ')}
                            />
                            {mine && (
                                <Button
                                    variant="ghost"
                                    className="-ml-2 mt-1 px-2"
                                    onClick={() => handleRemove(entry)}
                                    loading={removingKey === entryKey(target)}
                                    aria-label={`${target.title} 나중에 듣기 해제`}
                                >
                                    나중에 듣기 해제
                                </Button>
                            )}
                        </li>
                    )
                })}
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
