import { Link } from 'react-router-dom'
import { Disc3, Play } from 'lucide-react'
import { weeklyCountLine } from '../dig/weeklyDig'
import { Button, CoverArt } from '../ui'

// 맨 앞 커버(다음 곡) 뒤에 부채꼴로 비치는 두 장. 가까운 쪽부터
const FAN_BACK = [
    'translate-x-[7%] -translate-y-[2.5%] rotate-[3.5deg] scale-[0.93] opacity-80',
    'translate-x-[14%] -translate-y-[5%] rotate-[7deg] scale-[0.86] opacity-55',
]

// 이번 주 묶음이 있으면 남은 곡, 다 들었으면 결과, 없거나 못 읽으면 고정 안내
function digView({ state, data }) {
    const songs = data?.songs ?? []
    if (state === 'ready' && data?.status === 'READY') {
        const next = songs[0]
        return {
            title: '이번 주 디깅',
            text: `${data.total}곡 중 ${data.remaining}곡이 남았습니다.`,
            heard: data.total - data.remaining,
            total: data.total,
            songs,
            next,
            rowTitle: next ? `${next.title} · ${next.artist}` : '이번 주 디깅',
            rowText: next ? `이번 주 디깅 · ${data.remaining}곡 남음` : `${data.remaining}곡 남음`,
            action: data.remaining === data.total ? '디깅 시작' : '이어서 듣기',
            to: '/dig/weekly',
        }
    }
    if (state === 'ready' && data?.status === 'DONE') {
        return {
            title: '이번 주 디깅',
            text: '이번 주 디깅을 모두 들었습니다.',
            detail: weeklyCountLine(data.total, data.saved ?? 0, data.rated ?? 0),
            songs,
            rowTitle: '이번 주 디깅',
            rowText: '모두 들었습니다',
            action: '내 취향으로 디깅하기',
            rowAction: '더 디깅하기',
            to: '/dig',
        }
    }
    return {
        title: '디깅',
        text: '모르는 곡을 30초씩 듣고 넘기거나 담아 보세요.',
        songs: [],
        rowTitle: '디깅',
        rowText: '모르는 곡을 30초씩 들어 보세요',
        action: '디깅 시작',
        to: '/dig',
    }
}

const largeCover = (url) => url?.replace('100x100', '400x400')

function CoverFan({ songs }) {
    return (
        <div aria-hidden="true" className="relative aspect-square w-full">
            {songs.slice(1, 3).map((song, index) => (
                <CoverArt
                    key={song.itunesTrackId}
                    src={largeCover(song.imageUrl)}
                    shadow=""
                    className={`absolute inset-0 w-full ${FAN_BACK[index]}`}
                />
            )).reverse()}
            <CoverArt src={largeCover(songs[0].imageUrl)} priority shadow="mb-cover-lift-head" className="absolute inset-0 w-full" />
        </div>
    )
}

// lg 미만은 첫 화면에 인기 곡이 걸리도록 한 줄로 줄임. 주 단추는 위의 '바로 평가하기' 하나라 여기는 옆 칸과 같은 선 단추
function DigRow({ view }) {
    return (
        <section aria-labelledby="home-dig">
            <h2 id="home-dig" className="sr-only">{view.title}</h2>
            <Link
                to={view.to}
                className="mb-tap grid max-w-[520px] grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-mb-on-cover-hover p-2.5 hover:bg-mb-surface-3"
            >
                {view.songs[0] ? (
                    <CoverArt src={view.songs[0].imageUrl?.replace('100x100', '200x200')} alt="" size={48} priority />
                ) : (
                    <span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-md bg-mb-on-cover-hover"><Disc3 className="h-6 w-6" /></span>
                )}
                <span className="min-w-0">
                    <span className="block truncate text-title font-bold">{view.rowTitle}</span>
                    <span className="block truncate text-sm text-mb-text-2">{view.rowText}</span>
                </span>
                <span className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-mb-on-cover shadow-[inset_0_0_0_1.5px_var(--mb-on-cover-line)]">
                    <Play className="h-3.5 w-3.5 fill-current max-[379px]:hidden" aria-hidden="true" />
                    {view.rowAction ?? view.action}
                </span>
            </Link>
        </section>
    )
}

function DigCard({ view }) {
    const hasCovers = view.songs.length > 0
    return (
        <section aria-labelledby="home-dig" className={hasCovers ? 'grid grid-cols-[160px_minmax(0,1fr)] items-center gap-9 xl:grid-cols-[200px_minmax(0,1fr)] xl:gap-12' : ''}>
            {hasCovers && <CoverFan songs={view.songs} />}
            <div className="min-w-0">
                <h2 id="home-dig" className="text-stat font-extrabold tracking-[-0.02em]">{view.title}</h2>
                <p className="mt-1 text-body text-mb-on-cover-2">{view.text}</p>
                {view.detail && <p className="text-body text-mb-on-cover-2">{view.detail}</p>}
                {view.total > 0 && (
                    <div aria-hidden="true" className="mt-3.5 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--mb-on-cover)_22%,transparent)]">
                        <div className="h-full rounded-full bg-mb-on-cover" style={{ width: `${(view.heard / view.total) * 100}%` }} />
                    </div>
                )}
                {view.next && (
                    <p className="mt-4 text-sm text-mb-on-cover-2">
                        다음 곡
                        <span className="mt-0.5 line-clamp-2 text-lead font-bold leading-snug text-mb-on-cover">{view.next.title} · {view.next.artist}</span>
                    </p>
                )}
                <Button variant="coverLine" to={view.to} className="mt-[18px]">
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    {view.action}
                </Button>
            </div>
        </section>
    )
}

// 홈 머리의 이번 주 디깅. 읽는 동안 한 줄짜리는 같은 높이의 빈 줄, 옆 칸은 왼쪽 글이 높이를 정하므로 빈칸
export default function HomeDig({ summary, compact }) {
    if (summary.state === 'loading') {
        return <div aria-busy="true" className={compact ? 'h-[68px] max-w-[520px] rounded-2xl bg-mb-on-cover-hover' : undefined} />
    }
    const view = digView(summary)
    return compact ? <DigRow view={view} /> : <DigCard view={view} />
}
