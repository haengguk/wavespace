import { Link } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import SongPreviewButton from '../artist/SongPreviewButton'
import { CoverArt, Skeleton } from '../ui'

const MENTIONED_URL = '/api/board/popular-songs?size=5'
const SONGS_URL = '/api/songs/popular?size=5'
const LISTS_URL = '/api/lists?sort=popular&size=3'
const ROW_TITLE = "block truncate text-sm font-semibold leading-tight text-mb-text after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

const itemsOf = (data) => (Array.isArray(data) ? data : data?.content ?? [])

const loadingRows = <Skeleton count={3} height={36} containerClassName="mt-3 flex flex-col gap-2.5" borderRadius={6} />

// 오른쪽 묶음 하나. 상자 없이 작은 제목과 줄만
function Section({ title, aside, to, children }) {
    return (
        <section>
            <div className="flex items-center justify-between gap-3 text-sm">
                <h2 className="font-bold tracking-[-0.01em] text-mb-text">{title}</h2>
                {aside && <span className="shrink-0 text-mb-text-2">{aside}</span>}
                {to && <Link to={to} aria-label={`${title} 모두 보기`} className="mb-hit shrink-0 rounded text-mb-text-2 hover:text-mb-text hover:underline">모두 보기</Link>}
            </div>
            {children}
        </section>
    )
}

function SongRows({ songs }) {
    return (
        <ol className="mt-2">
            {songs.map((song) => (
                <li key={song.itunesTrackId ?? song.id ?? song.songId} className="group relative flex items-center gap-2.5 py-[5px]">
                    {/* 커버에 올리면 작은 ▶. 누르면 이동 없이 아래 플레이어에서 미리듣기 */}
                    <span className="relative h-9 w-9 shrink-0">
                        <CoverArt src={song.imageUrl} alt="" size={36} shadow="" />
                        <SongPreviewButton song={song} variant="cover" eager={false} />
                    </span>
                    <span className="min-w-0 flex-1">
                        <Link to={`/songs/${song.itunesTrackId || song.id || song.songId}`} className={ROW_TITLE}>{song.title}</Link>
                        <span className="block truncate text-sm leading-tight text-mb-text-2">{song.artist}</span>
                    </span>
                    {song.postCount > 0 && <span className="shrink-0 text-sm text-mb-text-2">글 {song.postCount}</span>}
                </li>
            ))}
        </ol>
    )
}

// 최근 30일에 두 명 이상이 글에 첨부한 곡. 글이 적으면 비므로 그때(또는 실패하면)는 '지금 인기 곡'으로 채워 빈 칸 방지
function Songs() {
    const mentioned = useApiData(MENTIONED_URL)
    const mentionedSongs = itemsOf(mentioned.data)
    const fallback = mentioned.state === 'error' || (mentioned.state === 'ready' && mentionedSongs.length === 0)
    const popular = useApiData(fallback ? SONGS_URL : null)
    const popularSongs = itemsOf(popular.data)

    if (mentionedSongs.length > 0) return <Section title="요즘 많이 언급된 곡" aside="최근 30일"><SongRows songs={mentionedSongs} /></Section>
    if (fallback && popular.state !== 'loading') {
        return popularSongs.length > 0 ? <Section title="지금 인기 곡" to="/rankings"><SongRows songs={popularSongs} /></Section> : null
    }
    return (
        <section aria-busy="true">
            <Skeleton width={120} height={14} />
            {loadingRows}
        </section>
    )
}

function PopularLists() {
    const { data, state } = useApiData(LISTS_URL)
    const lists = itemsOf(data)
    // 부가 영역이라 실패하거나 비면 통째로 숨김
    if (state === 'error' || (state === 'ready' && lists.length === 0)) return null
    return (
        <Section title="인기 리스트" to="/lists">
            {state === 'loading' && loadingRows}
            <ul className="mt-2">
                {lists.map((list) => (
                    <li key={list.id} className="group relative flex items-center gap-2.5 py-[5px]">
                        <span className="grid h-9 w-9 shrink-0 grid-cols-2 overflow-hidden rounded-md outline outline-1 outline-offset-[-1px] outline-black/[0.08]" aria-hidden="true">
                            {Array.from({ length: 4 }, (_, index) => {
                                const cover = list.previewImages?.[index]
                                return cover
                                    ? <img key={index} src={cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                    : <span key={index} className="bg-mb-surface-2" />
                            })}
                        </span>
                        <span className="min-w-0 flex-1">
                            <Link to={`/lists/${list.id}`} className={ROW_TITLE}>{list.title}</Link>
                            <span className="block truncate text-sm leading-tight text-mb-text-2">
                                {[list.owner?.username, `${list.itemCount ?? 0}개`].filter(Boolean).join(' · ')}
                            </span>
                        </span>
                    </li>
                ))}
            </ul>
        </Section>
    )
}

// 커뮤니티의 오른쪽 칸(데스크톱 전용). 묶음 사이에만 얇은 선
export default function CommunitySidebar() {
    return (
        <div className="[&>section+section]:mt-5 [&>section+section]:border-t [&>section+section]:border-mb-border [&>section+section]:pt-5">
            <Songs />
            <PopularLists />
        </div>
    )
}
