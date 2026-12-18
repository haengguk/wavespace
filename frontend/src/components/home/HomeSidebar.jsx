import { Link } from 'react-router-dom'
import { Heart, MessageCircle } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import useNearViewport from '../../hooks/useNearViewport'
import ConcertRow from '../concert/ConcertRow'
import { KopisCredit } from '../concert/SourceCredit'
import MoreLink from '../content/MoreLink'
import FollowButton from '../follow/FollowButton'
import { suggestionReason } from '../follow/suggestionReason'
import { Avatar, ErrorNotice, Skeleton, UserLink } from '../ui'

// 예정 공연은 가까운 순이라 거르지 않으면 늘 내일의 작은 공연만 보임. 수가 적은 내한 공연으로 좁힘
const CONCERTS_URL = '/api/concerts?status=UPCOMING&foreignTour=true&page=0&size=3'
const POPULAR_LISTS_URL = '/api/lists?sort=popular&size=3'
const SUGGESTIONS_URL = '/api/users/me/follow-suggestions?size=3'
const POSTS_URL = '/api/board?size=4&sort=createdAt,desc'

const pageItems = (data) => (Array.isArray(data) ? data : data?.content || [])

// 오른쪽 묶음 공통 틀. 부가 영역이라 비면 통째로 숨기고 오류는 한 줄로만 알림
function Panel({ title, to, state, empty, footer, children }) {
    if (state === 'ready' && empty) return null
    return (
        <section>
            <div className="mb-3 flex min-h-10 items-center justify-between gap-2">
                <h2 className="text-section font-bold tracking-[-0.02em] text-mb-text">{title}</h2>
                {to && <MoreLink to={to} title={title} />}
            </div>
            {state === 'loading' && <Skeleton height={190} borderRadius={10} />}
            {state === 'error' && <ErrorNotice>불러오지 못했습니다.</ErrorNotice>}
            {state === 'ready' && <ul className="divide-y divide-mb-border border-y border-mb-border">{children}</ul>}
            {state === 'ready' && footer}
        </section>
    )
}

const STAT_CLASS = 'inline-flex shrink-0 items-center gap-1'

function UpcomingConcerts() {
    const { data, state } = useApiData(CONCERTS_URL)
    const concerts = data?.items ?? []
    return (
        <Panel title="다가오는 내한 공연" to="/concerts?foreign=1" state={state} empty={concerts.length === 0} footer={<KopisCredit className="mt-3" />}>
            {concerts.map((concert) => <ConcertRow key={concert.kopisId} concert={concert} />)}
        </Panel>
    )
}

function PopularLists() {
    const { data, state } = useApiData(POPULAR_LISTS_URL)
    const lists = pageItems(data)
    return (
        <Panel title="인기 리스트" to="/lists" state={state} empty={lists.length === 0}>
            {lists.map((list) => (
                <li key={list.id}>
                    <Link to={`/lists/${list.id}`} className="group flex min-h-16 items-center gap-3 py-2.5">
                        <span className="grid h-12 w-12 shrink-0 grid-cols-2 overflow-hidden rounded-md" aria-hidden="true">
                            {Array.from({ length: 4 }, (_, index) => {
                                const cover = list.previewImages?.[index]
                                return cover
                                    ? <img key={index} src={cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                    : <span key={index} className="bg-mb-surface-2" />
                            })}
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-title font-semibold text-mb-text group-hover:underline">{list.title}</span>
                            <span className="mt-0.5 flex items-center gap-2.5 text-sm text-mb-text-2">
                                <span className="truncate">{[list.owner?.username, `${list.itemCount}개`].filter(Boolean).join(' · ')}</span>
                                <span className={STAT_CLASS}><Heart className="h-3.5 w-3.5" aria-hidden="true" />{list.likeCount}<span className="sr-only">명이 좋아함</span></span>
                                <span className={STAT_CLASS}><MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />{list.commentCount}<span className="sr-only">개 댓글</span></span>
                            </span>
                        </span>
                    </Link>
                </li>
            ))}
        </Panel>
    )
}

function RecommendedUsers() {
    const { data, state } = useApiData(SUGGESTIONS_URL)
    const people = Array.isArray(data) ? data : []
    return (
        <Panel title="추천 회원" state={state} empty={people.length === 0}>
            {people.map((person) => (
                <li key={person.id} className="flex min-h-16 items-center gap-3 py-2.5">
                    <Avatar name={person.username} path={person.avatarPath} size={36} />
                    <div className="min-w-0 flex-1">
                        <UserLink userId={person.id} username={person.username} className="block truncate text-title font-semibold text-mb-text hover:underline">
                            {person.username}
                        </UserLink>
                        <p className="truncate text-sm text-mb-text-2">{suggestionReason(person)}</p>
                    </div>
                    <FollowButton userId={person.id} username={person.username} size="sm" emphasis="quiet" className="!min-w-[76px]" />
                </li>
            ))}
        </Panel>
    )
}

function RecentPosts() {
    const { data, state } = useApiData(POSTS_URL)
    const posts = pageItems(data)
    return (
        <Panel title="커뮤니티 최근 글" to="/community" state={state} empty={posts.length === 0}>
            {posts.map((post) => (
                <li key={post.id}>
                    <Link to={`/board/${post.id}`} className="group flex min-h-[52px] items-center gap-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-title font-medium text-mb-text group-hover:underline">{post.title}</span>
                        <span className={`${STAT_CLASS} text-sm text-mb-text-2`}>
                            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />{post.commentCount || 0}<span className="sr-only">개 댓글</span>
                        </span>
                    </Link>
                </li>
            ))}
        </Panel>
    )
}

// lazy: 타임라인 아래 접힌 영역일 때 화면에 가까워져야 요청
export default function HomeSidebar({ lazy = false }) {
    const [ref, near] = useNearViewport({ lazy })
    return (
        <div ref={ref} className="space-y-11">
            {near && (
                <>
                    <UpcomingConcerts />
                    <PopularLists />
                    <RecommendedUsers />
                    <RecentPosts />
                </>
            )}
        </div>
    )
}
