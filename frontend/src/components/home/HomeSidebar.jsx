import { Link } from 'react-router-dom'
import { ChevronRight, Heart, MessageSquare } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import useNearViewport from '../../hooks/useNearViewport'
import { formatDate } from '../../utils/formatDate'
import FollowButton from '../follow/FollowButton'
import { suggestionReason } from '../follow/suggestionReason'
import { ArtistLink, Avatar, Button, CoverArt, ErrorNotice, Skeleton, UserLink } from '../ui'
import { authorName } from '../../utils/userName'

const POPULAR_SONGS_URL = '/api/songs/popular?size=6'
const POPULAR_LISTS_URL = '/api/lists?sort=popular&size=3'
const SUGGESTIONS_URL = '/api/users/me/follow-suggestions?size=3'
const POSTS_URL = '/api/board?size=4&sort=createdAt,desc'
const WEEKLY_DIG_URL = '/api/dig/weekly/summary'

const pageItems = (data) => (Array.isArray(data) ? data : data?.content || [])

// 사이드바 묶음 공통 틀. 부가 영역이라 비면 통째로 숨기고 오류는 한 줄로만 알림
function Panel({ title, to, moreLabel = '더 보기', state, empty, children }) {
    if (state === 'ready' && empty) return null
    return (
        <section className="rounded-lg border border-mb-border/80 bg-mb-surface p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-lead font-semibold text-mb-text">{title}</h2>
                {to && (
                    <Link to={to} className="mb-more relative inline-flex min-h-9 items-center gap-0.5 rounded text-sm font-medium text-mb-text-2 before:absolute before:-inset-y-1 before:inset-x-0 before:content-[''] hover:text-mb-text">
                        {moreLabel}
                        <ChevronRight className="mb-more-arrow h-4 w-4" aria-hidden="true" />
                    </Link>
                )}
            </div>
            {state === 'loading' && <Skeleton height={120} borderRadius={8} />}
            {state === 'error' && <ErrorNotice>불러오지 못했습니다.</ErrorNotice>}
            {state === 'ready' && children}
        </section>
    )
}

function PopularSongs() {
    const { data, state } = useApiData(POPULAR_SONGS_URL)
    const songs = pageItems(data).filter((song) => song.itunesTrackId)
    return (
        <Panel title="지금 인기 곡" state={state} empty={songs.length === 0}>
            <ul className="grid grid-cols-3 gap-x-3 gap-y-4">
                {songs.map((song) => (
                    // 곡 링크가 칸 전체를 덮고 아티스트 링크만 그 위로 올림
                    <li key={song.itunesTrackId} className="group relative min-w-0">
                        <CoverArt src={song.imageUrl?.replace('100x100', '200x200')} alt="" className="mb-cover-lift w-full" />
                        <Link
                            to={`/songs/${song.itunesTrackId}`}
                            className="mt-1.5 block truncate rounded text-sm font-semibold text-mb-text after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"
                        >
                            {song.title}
                        </Link>
                        <p className="truncate text-sm text-mb-text-2">
                            <ArtistLink name={song.artist} itunesArtistId={song.itunesArtistId} />
                        </p>
                    </li>
                ))}
            </ul>
        </Panel>
    )
}

function PopularLists() {
    const { data, state } = useApiData(POPULAR_LISTS_URL)
    const lists = pageItems(data)
    return (
        <Panel title="인기 리스트" to="/lists" state={state} empty={lists.length === 0}>
            <ul className="-mx-2">
                {lists.map((list) => (
                    <li key={list.id}>
                        <Link to={`/lists/${list.id}`} className="flex items-center gap-3 rounded-lg p-2 hover:bg-mb-surface-2">
                            <span className="grid h-16 w-16 shrink-0 grid-cols-2 gap-0.5 overflow-hidden rounded" aria-hidden="true">
                                {Array.from({ length: 4 }, (_, index) => {
                                    const cover = list.previewImages?.[index]
                                    return cover
                                        ? <img key={index} src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
                                        : <span key={index} className="bg-mb-bg" />
                                })}
                            </span>
                            <span className="min-w-0">
                                <span className="line-clamp-2 font-semibold leading-snug text-mb-text">{list.title}</span>
                                <span className="mt-0.5 block truncate text-sm text-mb-text-2">
                                    {[list.owner?.username, `${list.itemCount}개`].filter(Boolean).join(' · ')}
                                </span>
                                <span className="mt-0.5 flex items-center gap-3 text-sm text-mb-text-2">
                                    <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" aria-hidden="true" />{list.likeCount}<span className="sr-only">명이 좋아함</span></span>
                                    <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />{list.commentCount}<span className="sr-only">개 댓글</span></span>
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </Panel>
    )
}

function RecommendedUsers() {
    const { data, state } = useApiData(SUGGESTIONS_URL)
    const people = Array.isArray(data) ? data : []
    return (
        <Panel title="추천 사용자" state={state} empty={people.length === 0}>
            <ul className="space-y-3">
                {people.map((person) => (
                    <li key={person.id} className="flex items-center gap-3">
                        <Avatar name={person.username} path={person.avatarPath} size={40} />
                        <div className="min-w-0 flex-1">
                            <UserLink userId={person.id} username={person.username} className="block truncate font-semibold text-mb-text hover:underline">
                                {person.username}
                            </UserLink>
                            <p className="truncate text-sm text-mb-text-2">{suggestionReason(person)}</p>
                        </div>
                        <FollowButton userId={person.id} username={person.username} size="sm" />
                    </li>
                ))}
            </ul>
        </Panel>
    )
}

function RecentPosts() {
    const { data, state } = useApiData(POSTS_URL)
    const posts = pageItems(data)
    return (
        <Panel title="커뮤니티 최근 글" to="/board" state={state} empty={posts.length === 0}>
            <ul className="-mx-2">
                {posts.map((post) => (
                    <li key={post.id}>
                        <Link to={`/board/${post.id}`} className="block rounded-lg px-2 py-2 hover:bg-mb-surface-2">
                            <span className="block truncate font-semibold leading-snug text-mb-text">{post.title}</span>
                            <span className="mt-0.5 flex items-center gap-2 text-sm text-mb-text-2">
                                <span className="truncate">{authorName(post.username)}</span>
                                <span>{formatDate(post.createdAt)}</span>
                                <span className="inline-flex items-center gap-1"><MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />{post.commentCount || 0}<span className="sr-only">개 댓글</span></span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </Panel>
    )
}

function DigPanel({ title, text, action, to }) {
    return (
        <section className="rounded-lg border border-mb-border/80 bg-mb-surface p-4">
            <h2 className="text-lead font-semibold text-mb-text">{title}</h2>
            <p className="mt-1 text-body text-mb-text-2">{text}</p>
            <Button variant="secondary" to={to} className="mt-3 w-full">{action}</Button>
        </section>
    )
}

// 이번 주 디깅 묶음이 있으면 남은 곡 수, 없거나 못 읽으면 고정 안내. 요약 API는 DB만 읽음.
// 작성기가 주 행동이라 코발트 대신 보조 버튼이고, 읽는 동안은 고정 안내와 같은 높이의 자리만 잡음.
// 모바일은 사이드바가 피드 아래로 내려가므로 홈이 피드 위에 따로 둠
export function DigEntry() {
    const { data, state } = useApiData(WEEKLY_DIG_URL)
    if (state === 'loading') {
        return (
            <section aria-busy="true" className="rounded-lg border border-mb-border/80 bg-mb-surface p-4">
                <Skeleton width={96} height={24} />
                <Skeleton height={20} className="mt-2" />
                <Skeleton height={44} borderRadius={8} className="mt-3" />
            </section>
        )
    }
    if (state === 'ready' && data?.status === 'READY') {
        const first = data.remaining === data.total
        return (
            <DigPanel
                title="이번 주 디깅"
                text={`${data.total}곡 중 ${data.remaining}곡이 남았습니다.`}
                action={first ? '디깅 시작' : '이어서 듣기'}
                to="/dig/weekly"
            />
        )
    }
    if (state === 'ready' && data?.status === 'DONE') {
        return <DigPanel title="이번 주 디깅" text="이번 주 디깅을 모두 들었습니다." action="내 취향으로 디깅하기" to="/dig" />
    }
    return <DigPanel title="디깅" text="모르는 곡을 30초씩 듣고 넘기거나 담아 보세요." action="디깅 시작" to="/dig" />
}

// showDig: 디깅 카드를 여기 둘지(모바일은 홈 피드 위). lazy: 피드 아래 접힌 영역일 때 화면에 가까워져야 패널 요청
export default function HomeSidebar({ showDig = true, lazy = false }) {
    const [ref, near] = useNearViewport({ lazy })
    return (
        <div ref={ref} className="space-y-4">
            {showDig && <DigEntry />}
            {near && (
                <>
                    <PopularSongs />
                    <PopularLists />
                    <RecommendedUsers />
                    <RecentPosts />
                </>
            )}
        </div>
    )
}
