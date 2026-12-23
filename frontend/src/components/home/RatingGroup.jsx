import { useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useCursorList } from '../../hooks/useCursorList'
import { useListSnapshot } from '../../hooks/useListSnapshot'
import { formatDateTime } from '../../utils/formatDate'
import { formatRelativeTime } from '../../utils/formatRelativeTime'
import { formatRating, roundToHalf } from '../../utils/rating'
import { groupCountText, groupRatingsUrl } from '../../utils/ratingGroup'
import { reviewSubject } from '../../utils/reviewSubject'
import { authorName } from '../../utils/userName'
import { Avatar, Button, ErrorNotice, OperatorBadge, RatingLine, Skeleton, SubjectArt, SubjectSubline, UserLink } from '../ui'

const PAGE_SIZE = 20
// 커버 줄은 여섯 칸. 다 담기지 않으면 마지막 칸이 남은 개수
const TILES = 6
const ROW_LINK = "block truncate rounded text-body font-semibold leading-snug text-mb-text after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

// 제목은 곡·앨범·아티스트 화면, 별점은 리뷰 상세로. 묶이지 않은 평가 줄과 같은 규칙
function RatedRow({ review }) {
    const subject = reviewSubject(review)
    return (
        <li className="relative flex min-h-[60px] items-center gap-3">
            <SubjectArt shape={subject.imageShape} name={subject.title} src={subject.cover} photo={subject.photo} size={44} />
            <div className="min-w-0 flex-1">
                {subject.to
                    ? <Link to={subject.to} className={ROW_LINK}>{subject.title}</Link>
                    : <p className="truncate text-body font-semibold leading-snug text-mb-text">{subject.title}</p>}
                <SubjectSubline subject={subject} className="truncate text-sm text-mb-text-2" />
            </div>
            <Link
                to={`/reviews/${review.id}`}
                aria-label={`리뷰 보기, 5점 만점에 ${formatRating(roundToHalf(review.rating))}점`}
                className="mb-hit z-10 inline-flex shrink-0 rounded"
            >
                <RatingLine value={review.rating} size="sm" />
            </Link>
        </li>
    )
}

const SkeletonRow = () => (
    <li aria-hidden="true" className="flex min-h-[60px] items-center gap-3">
        <Skeleton containerClassName="h-11 w-11 shrink-0 leading-none" height="100%" borderRadius={6} />
        <div className="min-w-0 flex-1">
            <Skeleton width="45%" height={16} />
            <Skeleton width="30%" height={14} />
        </div>
    </li>
)

// 목록 맨 아래 가운데. 위쪽 화살표는 커버 줄까지 되돌아가지 않고 접는 단추
function ListFooter({ list, onFold }) {
    return (
        <div className="flex flex-col items-center">
            {list?.state === 'ready' && list.hasMore && (
                <Button variant="secondary" className="my-2" loading={list.loadingMore} onClick={list.loadMore}>평가 더 보기</Button>
            )}
            <button
                type="button"
                aria-label="접기"
                onClick={onFold}
                className="flex h-11 w-11 items-center justify-center rounded-full text-mb-text-2 transition-colors hover:bg-mb-surface-2 hover:text-mb-text"
            >
                <ChevronUp className="h-5 w-5" aria-hidden="true" />
            </button>
        </div>
    )
}

const rowsOf = (items) => items.map((item) => <RatedRow key={item.activityId} review={item.review} />)

// 이미 받은 최근 평가를 먼저 보이고 나머지 자리는 뼈대로 잡아, 이어 받는 동안 아래 줄이 밀리지 않음
// version은 새로 평가하거나 지울 때 달라지는 값. 처음과 다르면 지금 목록을 둔 채 첫 쪽부터 다시 받음
function RemainingRatings({ url, group, version, onFold }) {
    const [firstVersion] = useState(version)
    const list = useCursorList(url, PAGE_SIZE, { refreshKey: version === firstVersion ? 0 : version })
    const waiting = Math.min(group.count, PAGE_SIZE) - group.items.length
    return (
        <>
            <ul aria-busy={list.state === 'loading'}>
                {rowsOf(list.state === 'ready' ? list.items : group.items)}
                {list.state === 'loading' && Array.from({ length: waiting }, (_, index) => <SkeletonRow key={index} />)}
            </ul>
            {list.state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>나머지 평가를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
                </div>
            )}
            {list.moreError && <ErrorNotice className="mt-2">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>}
            <ListFooter list={list} onFold={onFold} />
        </>
    )
}

// 한 사람이 하루에 별점만 준 평가 여러 개를 한 줄로. 커버 줄을 누르면 그 자리에서 전부 펼쳐지고, 맨 아래 화살표로도 접힘
export default function RatingGroup({ item, now }) {
    const { actor, createdAt, ratingGroup: group } = item
    const url = groupRatingsUrl(actor.id, group.date)
    // 펼친 곡을 열어 보고 뒤로 돌아와도 펼쳐진 채로
    const { restored, save } = useListSnapshot(`${url} open`)
    const [open, setOpen] = useState(Boolean(restored?.open))
    const [opened, setOpened] = useState(open)
    const panelId = useId()
    const articleRef = useRef(null)
    const coversRef = useRef(null)
    const name = authorName(actor.username)
    const [countText, particle] = groupCountText(group)
    const covers = group.items.slice(0, group.count > TILES ? TILES - 1 : TILES)
    const rest = group.count - covers.length

    const toggle = () => {
        setOpened(true)
        setOpen(!open)
        save({ items: [], open: !open })
    }

    // 긴 목록을 맨 아래에서 접으면 보던 자리가 다른 글로 바뀌므로 묶음의 처음으로 옮긴 뒤 접음.
    // 누른 단추가 사라지므로 초점은 커버 줄로
    const fold = () => {
        const article = articleRef.current
        if (article.getBoundingClientRect().top < parseFloat(getComputedStyle(article).scrollMarginTop || '0')) {
            article.scrollIntoView({ block: 'start' })
        }
        coversRef.current.focus({ preventScroll: true })
        toggle()
    }

    return (
        <article ref={articleRef} className="scroll-mt-20 pb-3 pt-6">
            {/* 한 문장이라 이름을 자르지 않고, 길면 어절 단위로 줄바꿈 */}
            <div className="flex items-start gap-2">
                <UserLink decorative userId={actor.id} username={actor.username} className="flex shrink-0 rounded-full">
                    <Avatar name={name} path={actor.avatarPath} operator={actor.operator} size={28} />
                </UserLink>
                <p className="min-w-0 flex-1 break-keep py-1 text-sm text-mb-text-2 [overflow-wrap:anywhere]">
                    <UserLink userId={actor.id} username={actor.username} className="mb-hit font-semibold text-mb-text hover:underline">
                        {name}
                    </UserLink>
                    {/* 굵은 이름에 붙어 보이지 않게 한 칸 띄우되, '님이'만 다음 줄로 떨어지지 않는 빈칸 */}
                    {actor.operator ? <OperatorBadge className="-my-0.5 mx-1" /> : '\u00a0'}
                    님이 <b className="whitespace-nowrap font-semibold tabular-nums text-mb-text">{countText}</b>{particle}{' '}
                    <span className="whitespace-nowrap">
                        평가했습니다<span aria-hidden="true" className="mx-1.5">·</span>
                        <time dateTime={createdAt} title={formatDateTime(createdAt)}>{formatRelativeTime(createdAt, now)}</time>
                    </span>
                </p>
            </div>

            <button
                ref={coversRef}
                type="button"
                aria-label={`${name}님이 평가한 ${countText}`}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={toggle}
                className="group mb-3 mt-3.5 flex w-full items-center gap-3 rounded-[10px] text-left md:gap-4"
            >
                <span className="grid min-w-0 max-w-[472px] flex-1 grid-cols-6 gap-2">
                    {covers.map(({ activityId, review }) => {
                        const subject = reviewSubject(review)
                        return (
                            <SubjectArt
                                key={activityId}
                                shape={subject.imageShape}
                                name={subject.title}
                                src={subject.cover?.replace('100x100', '200x200')}
                                photo={subject.photo}
                                shadow="shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                                className="w-full"
                            />
                        )
                    })}
                    {rest > 0 && (
                        <span className="flex aspect-square items-center justify-center rounded-[10px] bg-mb-surface-2 text-sm font-semibold tabular-nums text-mb-text-2 transition-colors group-hover:bg-mb-surface-3">
                            +{rest.toLocaleString()}
                        </span>
                    )}
                </span>
                <span className="ml-auto flex h-11 w-6 shrink-0 items-center justify-center text-mb-text-2 transition-colors group-hover:text-mb-text">
                    <ChevronDown className="mb-chevron-flip h-5 w-5" data-flipped={open || undefined} aria-hidden="true" />
                </span>
            </button>

            <div id={panelId} className="mb-reveal" data-open={open || undefined} inert={!open}>
                <div className="min-h-0 overflow-hidden">
                    {opened && (group.count > group.items.length
                        ? <RemainingRatings url={url} group={group} version={`${item.activityId} ${group.count}`} onFold={fold} />
                        : <><ul>{rowsOf(group.items)}</ul><ListFooter onFold={fold} /></>)}
                </div>
            </div>
        </article>
    )
}
