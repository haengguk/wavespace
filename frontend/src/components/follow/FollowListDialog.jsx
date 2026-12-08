import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { usePagedList } from '../../hooks/usePagedList'
import { Avatar, Button, ErrorNotice, Skeleton, Tabs, UserLink, tabPanelProps } from '../ui'
import FollowButton from './FollowButton'

const CLOSE_MS = 150
const PAGE_SIZE = 20
const TAB_ITEMS = [
    { key: 'followers', label: '팔로워' },
    { key: 'following', label: '팔로잉' },
]
const EMPTY_TEXT = {
    followers: '아직 팔로워가 없습니다.',
    following: '아직 팔로우하는 사람이 없습니다.',
}
const ID_BASE = 'follow-list'

function FollowRows({ userId, tab, mine, onMyFollowingChange }) {
    const list = usePagedList(`/api/users/${userId}/${tab}`, PAGE_SIZE)
    const initialLoading = list.loading && list.items.length === 0
    const failedFirst = list.error && list.items.length === 0

    return (
        <>
            {initialLoading && (
                <div aria-busy="true" className="space-y-3 p-4">
                    <Skeleton height={44} borderRadius={8} count={3} />
                </div>
            )}

            {!list.loading && !list.error && list.items.length === 0 && (
                <p className="px-4 py-10 text-center text-sm text-mb-text-2">{EMPTY_TEXT[tab]}</p>
            )}

            {list.items.length > 0 && (
                <ul className="divide-y divide-mb-border">
                    {list.items.map((person) => (
                        <li key={person.id} className="flex items-center gap-3 px-4 py-3">
                            <Avatar name={person.username} path={person.avatarPath} size={40} />
                            <div className="min-w-0 flex-1">
                                <UserLink userId={person.id} username={person.username} preview={false} className="block truncate font-semibold text-mb-text hover:underline">
                                    {person.username}
                                </UserLink>
                                {person.bio && <p className="truncate text-sm text-mb-text-2">{person.bio}</p>}
                            </div>
                            <FollowButton
                                userId={person.id}
                                username={person.username}
                                followed={person.followedByMe}
                                emphasis="quiet"
                                size="sm"
                                onChange={mine ? (next) => onMyFollowingChange(next ? 1 : -1) : undefined}
                            />
                        </li>
                    ))}
                </ul>
            )}

            {list.error && (
                <div className="flex items-center gap-2 px-4 py-3">
                    <ErrorNotice>목록을 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={failedFirst ? list.reload : list.loadMore}>다시 불러오기</Button>
                </div>
            )}

            {list.loading && list.items.length > 0 && (
                <div aria-busy="true" className="px-4 pb-3"><Skeleton height={44} borderRadius={8} /></div>
            )}

            {!list.loading && !list.last && !list.error && (
                <div className="flex justify-center px-4 py-3">
                    <Button variant="secondary" onClick={list.loadMore}>더 보기</Button>
                </div>
            )}
        </>
    )
}

// 내 목록에서 사람을 팔로우·언팔로우하면 내 팔로잉 수가 바뀌므로 onMyFollowingChange로 알림.
export default function FollowListDialog({ userId, username, initialTab = 'followers', mine = false, onMyFollowingChange, onClose }) {
    const dialogRef = useRef(null)
    const closeTimerRef = useRef(null)
    const pressedBackdrop = useRef(false)
    const [closing, setClosing] = useState(false)
    const [tab, setTab] = useState(initialTab)

    useEffect(() => {
        const dialog = dialogRef.current
        if (dialog && !dialog.open) dialog.showModal()
        return () => clearTimeout(closeTimerRef.current)
    }, [])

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
            aria-labelledby="follow-dialog-title"
            className={`mb-dialog ${closing ? 'mb-dialog-closing' : ''} w-[min(480px,calc(100%-32px))] rounded-lg border border-mb-border/80 bg-mb-surface p-0 text-mb-text backdrop:bg-black/40`}
        >
            <div className="flex max-h-[min(640px,calc(100dvh-48px))] flex-col">
                <div className="flex items-center justify-between gap-2 pl-5 pr-2 pt-3">
                    <h2 id="follow-dialog-title" className="min-w-0 truncate text-xl font-semibold [overflow-wrap:anywhere]">{username}</h2>
                    <button
                        type="button"
                        onClick={requestClose}
                        aria-label="닫기"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                <Tabs label={`${username}의 팔로우`} idBase={ID_BASE} value={tab} onChange={setTab} items={TAB_ITEMS} className="px-1" />
                <div {...tabPanelProps(ID_BASE, tab)} className="min-h-[160px] overflow-y-auto">
                    <FollowRows key={tab} userId={userId} tab={tab} mine={mine} onMyFollowingChange={onMyFollowingChange} />
                </div>
            </div>
        </dialog>
    )
}
