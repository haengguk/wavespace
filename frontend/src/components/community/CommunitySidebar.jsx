import { Link } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import SongPreviewButton from '../artist/SongPreviewButton'
import { CoverArt, Skeleton } from '../ui'

const SONGS_URL = '/api/songs/popular?size=5'
const LISTS_URL = '/api/lists?sort=popular&size=3'
const ROW_TITLE = "block truncate text-sm font-semibold text-mb-text after:absolute after:inset-0 after:content-[''] group-hover:underline focus-visible:outline-none focus-visible:after:rounded-[10px] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-mb-accent"

const itemsOf = (data) => (Array.isArray(data) ? data : data?.content ?? [])

// 오른쪽 묶음 하나. 부가 영역이라 실패하거나 비면 통째로 숨김
function Section({ title, to, state, empty, children }) {
    if (state === 'error' || (state === 'ready' && empty)) return null
    return (
        <section className="py-6 first:pt-5">
            <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-title font-bold tracking-[-0.01em] text-mb-text">{title}</h2>
                {to && <Link to={to} className="rounded text-sm text-mb-text-2 hover:text-mb-text hover:underline">모두 보기</Link>}
            </div>
            {state === 'loading'
                ? <Skeleton count={3} height={40} containerClassName="flex flex-col gap-2" borderRadius={8} />
                : children}
        </section>
    )
}

function PopularSongs() {
    const { data, state } = useApiData(SONGS_URL)
    const songs = itemsOf(data)
    return (
        <Section title="지금 인기 곡" to="/rankings" state={state} empty={songs.length === 0}>
            <ol>
                {songs.map((song, index) => (
                    <li key={song.id ?? song.itunesTrackId} className="group relative flex items-center gap-3 py-1.5">
                        <span className={`w-3 shrink-0 text-center text-sm font-semibold tabular-nums ${index < 3 ? 'text-mb-text' : 'text-mb-text-2'}`}>{index + 1}</span>
                        {/* 커버에 올리면 작은 ▶. 누르면 이동 없이 아래 플레이어에서 미리듣기 */}
                        <span className="relative h-10 w-10 shrink-0">
                            <CoverArt src={song.imageUrl} alt="" size={40} />
                            <SongPreviewButton song={song} variant="cover" eager={false} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <Link to={`/songs/${song.itunesTrackId || song.id}`} className={ROW_TITLE}>{song.title}</Link>
                            <span className="block truncate text-sm text-mb-text-2">{song.artist}</span>
                        </span>
                    </li>
                ))}
            </ol>
        </Section>
    )
}

function PopularLists() {
    const { data, state } = useApiData(LISTS_URL)
    const lists = itemsOf(data)
    return (
        <Section title="인기 리스트" to="/lists" state={state} empty={lists.length === 0}>
            <ul>
                {lists.map((list) => (
                    <li key={list.id} className="group relative flex items-center gap-3 py-1.5">
                        <span className="grid h-10 w-10 shrink-0 grid-cols-2 overflow-hidden rounded-md outline outline-1 outline-offset-[-1px] outline-black/[0.08]" aria-hidden="true">
                            {Array.from({ length: 4 }, (_, index) => {
                                const cover = list.previewImages?.[index]
                                return cover
                                    ? <img key={index} src={cover} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                                    : <span key={index} className="bg-mb-surface-2" />
                            })}
                        </span>
                        <span className="min-w-0 flex-1">
                            <Link to={`/lists/${list.id}`} className={ROW_TITLE}>{list.title}</Link>
                            <span className="block truncate text-sm text-mb-text-2">
                                {[list.owner?.username, `${list.itemCount ?? 0}개`].filter(Boolean).join(' · ')}
                            </span>
                        </span>
                    </li>
                ))}
            </ul>
        </Section>
    )
}

// 커뮤니티 시안의 오른쪽 칸(데스크톱 전용). 묶음 사이는 헤어라인 하나
export default function CommunitySidebar() {
    return (
        <div className="divide-y divide-mb-border">
            <PopularSongs />
            <PopularLists />
        </div>
    )
}
