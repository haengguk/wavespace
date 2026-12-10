import { useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import { useCursorList } from '../../hooks/useCursorList'
import { announceNotificationsRead } from '../../hooks/useUnreadCount'
import { logError } from '../../utils/logError'
import { Button, ErrorNotice, Skeleton } from '../ui'
import NotificationRow from './NotificationRow'

const URL = '/api/notifications'
const PAGE_SIZE = 15

function PanelSkeleton() {
    return (
        <div aria-busy="true" className="divide-y divide-mb-border">
            {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex gap-3 p-4">
                    <Skeleton circle width={40} height={40} />
                    <div className="flex-1">
                        <Skeleton width="80%" />
                        <Skeleton width={64} />
                    </div>
                </div>
            ))}
        </div>
    )
}

// 종 아래로 펼치는 알림 목록. 열 때마다 새로 마운트되어 최신 목록을 받음.
// modal은 모바일 시트(배경 차단·초점 가두기는 NotificationBell 담당)
export default function NotificationPanel({ id, panelRef, modal = false, state = 'open', onClose, onExitEnd }) {
    const list = useCursorList(URL, PAGE_SIZE, { restore: false })
    // 상대 시각의 기준 시점. 펼친 순간으로 고정
    const [now] = useState(() => Date.now())
    const markedRef = useRef(false)

    // 첫 목록 수신 뒤 한 번만 전체 읽음 처리. 이미 받은 항목은 read=false 그대로라 막대 표시에 사용
    useEffect(() => {
        if (list.state !== 'ready' || markedRef.current) return
        markedRef.current = true
        api.post(`${URL}/read-all`)
            .then(announceNotificationsRead)
            .catch((error) => logError('Failed to mark notifications as read', error))
    }, [list.state])

    return (
        <div
            id={id}
            ref={panelRef}
            role="dialog"
            aria-modal={modal || undefined}
            aria-labelledby={`${id}-title`}
            tabIndex={-1}
            data-state={state}
            onAnimationEnd={(event) => { if (state === 'closed' && event.target === event.currentTarget) onExitEnd?.() }}
            className="mb-menu-pop mb-menu-pop-right absolute right-0 top-full z-10 mt-2 flex w-[400px] flex-col overflow-hidden rounded-lg border border-mb-border bg-mb-surface focus:outline-none data-[state=closed]:pointer-events-none max-lg:fixed max-lg:inset-x-0 max-lg:top-16 max-lg:mt-0 max-lg:w-auto max-lg:origin-top max-lg:rounded-none max-lg:border-x-0"
        >
            <h2 id={`${id}-title`} className="shrink-0 border-b border-mb-border px-4 py-3 text-lead font-semibold text-mb-text">알림</h2>
            {/* 모달 시트에서는 대화상자 밖 종 단추에 닿지 못하는 스크린리더용 닫기. Tab 순서에는 넣지 않음 */}
            {modal && <button type="button" tabIndex={-1} onClick={onClose} className="sr-only">알림 닫기</button>}
            <div className="max-h-[min(520px,calc(100dvh-140px))] overflow-y-auto overscroll-contain">
                {list.state === 'loading' && <PanelSkeleton />}
                {list.state === 'error' && (
                    <div className="flex items-center gap-2 p-4">
                        <ErrorNotice>알림을 불러오지 못했습니다.</ErrorNotice>
                        <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
                    </div>
                )}
                {list.state === 'ready' && list.items.length === 0 && (
                    <div className="px-4 py-10 text-center">
                        <p className="font-semibold text-mb-text">아직 알림이 없습니다</p>
                        <p className="mt-1 text-sm text-mb-text-2">팔로우, 좋아요, 댓글이 생기면 여기에 모입니다.</p>
                    </div>
                )}
                {list.state === 'ready' && list.items.length > 0 && (
                    <ul className="divide-y divide-mb-border">
                        {list.items.map((item) => <NotificationRow key={item.id} item={item} now={now} />)}
                    </ul>
                )}
                {list.moreError && <ErrorNotice className="px-4 pt-3">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>}
                {list.state === 'ready' && list.hasMore && (
                    <div className="flex justify-center border-t border-mb-border p-2">
                        <Button variant="ghost" className="w-full" loading={list.loadingMore} onClick={list.loadMore}>이전 알림 더 보기</Button>
                    </div>
                )}
            </div>
        </div>
    )
}
