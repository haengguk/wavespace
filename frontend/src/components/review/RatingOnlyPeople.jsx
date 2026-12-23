import { useRef, useState } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { formatRating } from '../../utils/rating'
import { Avatar, Button, DialogShell, ErrorNotice, OperatorBadge, RatingLine, SectionHeader, Skeleton, UserLink } from '../ui'
import StarIcon from '../ui/StarIcon'

const TITLE = '별점만 남긴 사람'

const Count = ({ value }) => <b className="font-semibold tabular-nums text-mb-text">{value.toLocaleString()}</b>

// 최근에 남긴 순서
function PeopleRows({ people, dialog = false }) {
    const { user } = useAuth()
    const [now] = useState(() => Date.now())
    return (
        <ul className={`divide-y divide-mb-border border-t border-mb-border ${dialog ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-2 md:px-6' : 'border-b'}`}>
            {people.items.map((person) => (
                <li key={person.id} className="flex items-center gap-4 py-4">
                    <Avatar name={person.username} path={person.avatarPath} operator={person.operator} size={44} />
                    <div className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                            {/* 창 안에서는 미리보기 카드가 창 뒤에 가려짐 */}
                            <span className="mb-hit-box min-w-0 truncate">
                                <UserLink userId={person.id} username={person.username} preview={!dialog} className="mb-hit font-semibold text-mb-text hover:underline">
                                    {person.username}
                                </UserLink>
                            </span>
                            {person.operator && <OperatorBadge />}
                            {user?.username === person.username && (
                                <span className="shrink-0 rounded-full bg-mb-accent px-2 py-0.5 text-xs font-semibold text-mb-accent-ink">나</span>
                            )}
                        </span>
                        <span className="mt-1.5 flex items-center gap-2 text-sm text-mb-text-2">
                            <RatingLine value={person.rating} size="sm" className="shrink-0" />
                            <span aria-hidden="true">·</span>
                            <time dateTime={person.ratedAt} title={formatDateTime(person.ratedAt)}>{formatRelativeTime(person.ratedAt, now)}</time>
                        </span>
                    </div>
                </li>
            ))}
            {/* 인원에는 있지만 이름을 보일 수 없는 사람 */}
            {people.last && people.withdrawn > 0 && (
                <li className="py-4 text-sm text-mb-text-2">탈퇴한 회원 {people.withdrawn.toLocaleString()}명</li>
            )}
        </ul>
    )
}

function MorePeople({ people, className }) {
    if (people.last) return null
    return (
        <div className={`flex flex-col items-center gap-2 ${className}`}>
            {people.more === 'failed' && <ErrorNotice>사람을 더 불러오지 못했습니다.</ErrorNotice>}
            <Button variant="secondary" loading={people.more === 'loading'} onClick={people.loadMore}>
                {people.more === 'failed' ? '다시 시도' : '더 보기'}
            </Button>
        </div>
    )
}

function PeopleDialog({ people, onClose }) {
    const dialogRef = useRef(null)
    return (
        <DialogShell
            ref={dialogRef}
            variant="sheet"
            sizeClass="w-[min(480px,calc(100%-32px))]"
            onClose={onClose}
            aria-labelledby="rating-only-title"
        >
            <div className="flex max-h-[min(640px,calc(100dvh-48px))] flex-col">
                <div className="flex shrink-0 items-center justify-between gap-2 pb-3 pl-5 pr-3 pt-4 md:pl-6">
                    <h2 id="rating-only-title" className="text-xl font-semibold">
                        {TITLE} <span className="font-medium tabular-nums text-mb-text-2">{people.total.toLocaleString()}</span>
                    </h2>
                    <button
                        type="button"
                        onClick={() => dialogRef.current?.close()}
                        aria-label="닫기"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-mb-text-2 hover:bg-mb-surface-2 hover:text-mb-text"
                    >
                        <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
                <PeopleRows people={people} dialog />
                <MorePeople people={people} className="shrink-0 border-t border-mb-border px-5 py-4 md:px-6" />
            </div>
        </DialogShell>
    )
}

// 리뷰 화면의 글 리뷰 목록 위 한 줄. 별점을 고르면 그 별점, 고르지 않으면 모든 별점의 사람. 두 명부터는 누르면 모두 보이는 창, 한 명이면 그 회원의 프로필 링크.
// waiting: 글 리뷰를 기다리는 중. 글 리뷰가 없으면 이 줄 대신 RatingOnlyList가 나오므로 정해질 때까지 자리만 지킴.
// 불러오지 못하면 줄만 빠지고 글 리뷰는 그대로
export function RatingOnlyLine({ people, waiting = false }) {
    const [open, setOpen] = useState(false)

    if (people.loading || (waiting && people.total > 0)) {
        return (
            <div aria-hidden="true" className="mt-3 flex h-6 items-center gap-2">
                <Skeleton circle width={24} height={24} containerClassName="flex" />
                <Skeleton width={190} height={12} containerClassName="flex" />
            </div>
        )
    }
    const { lead, total } = people
    if (total === 0) return null
    if (!lead) {
        return <p className="mt-3 text-sm leading-6 text-mb-text-2"><Count value={total} />명이 별점만 남겼습니다</p>
    }

    const avatar = <Avatar name={lead.username} path={lead.avatarPath} operator={lead.operator} size={24} />
    if (total === 1) {
        return (
            <div className="mt-3 flex items-center gap-2 text-sm leading-6 text-mb-text-2">
                <UserLink decorative userId={lead.id} username={lead.username} className="shrink-0 rounded-full">{avatar}</UserLink>
                <div className="flex min-w-0">
                    <span className="mb-hit-box min-w-0 truncate">
                        <UserLink userId={lead.id} username={lead.username} className="mb-hit font-semibold text-mb-text hover:underline">{lead.username}</UserLink>
                    </span>
                    <span className="shrink-0">님이 별점만 남겼습니다</span>
                </div>
                {/* 창이 없으므로 몇 점인지 여기서 보임 */}
                <span className="flex shrink-0 items-center gap-1">
                    <StarIcon fill={1} className="h-3.5 w-3.5" />
                    <b className="font-semibold tabular-nums text-mb-text">{formatRating(lead.rating)}</b>
                    <span className="sr-only">점</span>
                </span>
            </div>
        )
    }
    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOpen(true)}
                className="mb-hit mt-3 flex max-w-full items-center gap-2 rounded text-left text-sm leading-6 text-mb-text-2 transition-colors hover:text-mb-text"
            >
                {avatar}
                {/* 긴 이름만 말줄임하고 인원은 끝까지 */}
                <span className="flex min-w-0">
                    <span className="min-w-0 truncate font-semibold text-mb-text">{lead.username}</span>
                    <span className="shrink-0">님 외 <Count value={total - 1} />명이 별점만 남겼습니다</span>
                </span>
                <ChevronRight className="-ml-1 h-4 w-4 shrink-0" aria-hidden="true" />
            </button>
            {open && <PeopleDialog people={people} onClose={() => setOpen(false)} />}
        </>
    )
}

// 글 리뷰가 하나도 없을 때 목록 자리에 바로 보이는 사람들. 별점만 남긴 사람도 없으면 empty
export function RatingOnlyList({ people, empty = null, className = '' }) {
    if (people.loading) {
        return <div aria-busy="true" className={className}><Skeleton height={76} count={3} /></div>
    }
    if (people.failed) {
        return (
            <div className={`flex items-center gap-2 ${className}`}>
                <ErrorNotice>별점만 남긴 사람을 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" size="sm" onClick={people.retry}>다시 시도</Button>
            </div>
        )
    }
    if (people.total === 0) return empty
    return (
        <section aria-label={TITLE} className={className}>
            <SectionHeader sub title={TITLE} count={people.total} className="!mb-3" />
            <PeopleRows people={people} />
            <MorePeople people={people} className="mt-6" />
        </section>
    )
}
