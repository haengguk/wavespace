import { Link } from 'react-router-dom'
import { Heart, MessageCircle, Pin } from 'lucide-react'
import { Avatar, OperatorBadge, Skeleton, UserLink } from '../ui'
import { ROW_LINE, ROW_LINK } from '../ui/rowClass'
import CoverFan from './CoverFan'

// 휴대폰은 커버 띠 → 제목·설명 → 작성자 | 반응. md부터 커버 띠 | 제목·설명·작성자 | 반응 세 칸이고
// 커버 띠 칸은 네 장이 다 찬 폭(CoverFan의 72px + 20px × 3)으로 고정. 커버 수와 상관없이 줄마다 같은 세로선에서 제목 시작
const GRID = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-5 md:grid-cols-[132px_minmax(0,1fr)_auto]'
const FAN_CELL = 'col-span-2 md:col-span-1 md:row-span-2 md:self-center'

// 리스트 탐색·프로필과 리스트 상세의 '다른 리스트' 한 줄. 제목 링크가 줄 전체를 덮고 작성자와 댓글만 그 위층. 설명 전문은 리스트 상세가 맡음.
// 고정 표시는 고정 순서가 의미 있는 프로필 목록(showPinned)에서만
export default function ListRow({ list, titleAs = 'h2', showOwner = true, showPinned = false }) {
    const Title = titleAs
    const to = `/lists/${list.id}`
    const meta = (list.itemCount === 0
        ? ['항목 없음', '나만 볼 수 있음']
        : [`항목 ${list.itemCount.toLocaleString()}개`, list.ranked ? '순위 리스트' : null, list.private ? '비공개' : null]
    ).filter(Boolean).join(' · ')

    return (
        <li className={`group ${ROW_LINE} hover:[--fan-gap:var(--mb-fill)] ${GRID}`}>
            <div className={FAN_CELL}>
                <CoverFan covers={list.previewImages} />
            </div>
            <div className="col-span-2 mt-3 min-w-0 md:col-span-1 md:col-start-2 md:mt-0 md:self-end">
                <Title className="text-lead font-semibold leading-snug text-mb-text">
                    <Link to={to} className={`line-clamp-2 [overflow-wrap:anywhere] ${ROW_LINK}`}>{list.title}</Link>
                </Title>
                {list.description && (
                    <p className="mt-1 line-clamp-2 max-w-[65ch] text-body text-mb-text-2 [overflow-wrap:anywhere]">{list.description}</p>
                )}
            </div>
            <div className="mt-2.5 flex min-w-0 items-center gap-2 self-center text-sm text-mb-text-2 md:col-start-2 md:mt-2 md:self-start">
                {showPinned && list.pinned && (
                    <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-mb-text">
                        <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                        고정
                    </span>
                )}
                {showOwner ? (
                    <>
                        <UserLink decorative userId={list.owner.id} username={list.owner.username} className="relative z-10 shrink-0 rounded-full">
                            <Avatar name={list.owner.username} path={list.owner.avatarPath} operator={list.owner.operator} size={24} />
                        </UserLink>
                        <span className="mb-hit-box truncate">
                            <UserLink userId={list.owner.id} username={list.owner.username} className="mb-hit z-10 font-semibold text-mb-text hover:underline">
                                {list.owner.username}
                            </UserLink>
                            {list.owner.operator && <OperatorBadge className="ml-1.5" />}
                            {` · ${meta}`}
                        </span>
                    </>
                ) : <span className="truncate">{meta}</span>}
            </div>
            <div className="mt-2.5 flex items-center gap-4 text-sm tabular-nums text-mb-text-2 md:col-start-3 md:row-span-2 md:row-start-1 md:mt-0 md:gap-5 md:self-center md:pl-4">
                <span className="inline-flex items-center gap-1.5">
                    <Heart className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">좋아요</span>
                    {list.likeCount.toLocaleString()}
                </span>
                <Link
                    to={`${to}#comments`}
                    aria-label={`댓글 ${list.commentCount}개`}
                    className="relative z-10 inline-flex h-6 items-center gap-1.5 rounded before:absolute before:-inset-x-2 before:-inset-y-2.5 before:content-[''] hover:text-mb-text md:min-w-[3rem] md:justify-end"
                >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    {list.commentCount.toLocaleString()}
                </Link>
            </div>
        </li>
    )
}

export function ListRowsSkeleton({ count = 4 }) {
    return (
        <div aria-busy="true" className="divide-y divide-mb-border border-y border-mb-border">
            {Array.from({ length: count }, (_, index) => (
                <div key={index} className={GRID}>
                    <div className={FAN_CELL}><Skeleton height={72} width={132} borderRadius={6} /></div>
                    <div className="col-span-2 mt-3 md:col-span-1 md:mt-0">
                        <Skeleton height={20} width="40%" />
                        <Skeleton height={16} width="65%" />
                        <Skeleton height={14} width="25%" className="mt-2" />
                    </div>
                </div>
            ))}
        </div>
    )
}
