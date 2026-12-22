import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { loadUserSummary, patchCachedUserSummary, readCachedUserSummary } from '../../utils/userSummary'
import FollowButton from '../follow/FollowButton'
import Avatar from './Avatar'
import OperatorBadge from './OperatorBadge'
import Skeleton from './Skeleton'

const GAP = 8
const MARGIN = 8

// 앵커 아래에 두고, 화면 아래로 넘치면 위로 뒤집는다. 소개글이 늦게 들어와 높이가 바뀌면 다시 계산한다.
function place(card, anchor) {
    const rect = anchor.getBoundingClientRect()
    const height = card.offsetHeight
    const width = card.offsetWidth
    const flip = rect.bottom + GAP + height > window.innerHeight - MARGIN && rect.top - GAP - height >= MARGIN
    const left = Math.min(Math.max(rect.left, MARGIN), window.innerWidth - width - MARGIN)
    card.style.left = `${left}px`
    card.style.top = `${flip ? rect.top - GAP - height : rect.bottom + GAP}px`
    card.dataset.placement = flip ? 'top' : 'bottom'
}

export default function UserPreview({ anchorRef, userId, username, to, onPointerEnter, onPointerLeave }) {
    const cardRef = useRef(null)
    const [summary, setSummary] = useState(() => readCachedUserSummary(userId))
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let active = true
        loadUserSummary(userId)
            .then((data) => { if (active) setSummary(data) })
            .catch(() => { if (active) setFailed(true) })
        return () => { active = false }
    }, [userId])

    useLayoutEffect(() => {
        const card = cardRef.current
        const anchor = anchorRef.current
        if (!card || !anchor) return undefined
        const update = () => place(card, anchor)
        update()
        const observer = new ResizeObserver(update)
        observer.observe(card)
        window.addEventListener('resize', update)
        return () => {
            observer.disconnect()
            window.removeEventListener('resize', update)
        }
    }, [anchorRef])

    const bio = summary?.bio?.trim()

    // 낙관적 갱신과 되돌림 모두 카드 숫자와 캐시에 반영
    const handleFollowChange = (next) => {
        const delta = next ? 1 : -1
        setSummary((prev) => (prev ? { ...prev, followedByMe: next, followerCount: Math.max(0, prev.followerCount + delta) } : prev))
        const cached = readCachedUserSummary(userId)
        if (cached) patchCachedUserSummary(userId, { followedByMe: next, followerCount: Math.max(0, cached.followerCount + delta) })
    }

    return createPortal(
        <div
            ref={cardRef}
            role="group"
            aria-label={`${username} 미리보기`}
            onPointerEnter={onPointerEnter}
            onPointerLeave={onPointerLeave}
            className="mb-preview fixed left-0 top-0 z-[55] w-[280px] mb-float p-4"
        >
            <div className="flex items-center gap-3">
                <Avatar name={username} path={summary?.avatarPath} operator={summary?.operator} size={40} />
                <div className="min-w-0">
                    <p className="flex items-center gap-1.5">
                        <span className="min-w-0 truncate font-semibold text-mb-text">{username}</span>
                        {summary?.operator && <OperatorBadge />}
                    </p>
                    {bio && <p className="truncate text-sm text-mb-text-2">{bio}</p>}
                </div>
            </div>
            <p className="mt-3 flex h-5 items-center text-sm text-mb-text-2">
                {summary?.operator ? (
                    <>글 {summary.postCount}</>
                ) : summary ? (
                    <>리뷰 {summary.reviewCount} · 글 {summary.postCount} · 팔로워 {summary.followerCount}</>
                ) : failed ? (
                    '활동 정보를 불러오지 못했습니다.'
                ) : (
                    <Skeleton width={96} height={14} />
                )}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2">
                <Link to={to} tabIndex={-1} className="rounded text-sm font-semibold text-mb-accent-text hover:underline">
                    프로필 보기
                </Link>
                {summary && !summary.operator && (
                    <FollowButton
                        userId={userId}
                        username={username}
                        avatarPath={summary.avatarPath}
                        followed={summary.followedByMe}
                        emphasis="quiet"
                        size="sm"
                        tabIndex={-1}
                        onChange={handleFollowChange}
                    />
                )}
            </div>
        </div>,
        document.body,
    )
}
