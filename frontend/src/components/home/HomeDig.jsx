import { Link } from 'react-router-dom'
import { Disc3, Play } from 'lucide-react'
import { useAuth } from '../../context/authState'
import { readDigResume } from '../dig/digResume'
import { weeklyCountLine } from '../dig/weeklyDig'
import { Button, CoverArt } from '../ui'

// 맨 앞 커버(다음 곡) 뒤에 부채꼴로 비치는 두 장. 가까운 쪽부터
const FAN_BACK = [
    'translate-x-[7%] -translate-y-[2.5%] rotate-[3.5deg] scale-[0.93] opacity-80',
    'translate-x-[14%] -translate-y-[5%] rotate-[7deg] scale-[0.86] opacity-55',
]

// 이번 주 묶음이 있으면 남은 곡, 다 들었으면 결과와 다음에 들을 것, 없거나 못 읽으면 고정 안내.
// left는 오늘 하다 만 디깅의 남은 곡 수(0이면 없음). '/dig'로 보낼 때만 씀.
// 다 들은 뒤의 커버는 끝난 묶음이 아니라 단추를 누르면 나올 곡(next)
function digView({ state, data }, next, left) {
    const resume = left > 0 && { line: `하던 디깅이 ${left}곡 남았습니다.`, row: `${left}곡이 남았습니다.`, action: '이어서 듣기' }
    const songs = data?.songs ?? []
    if (state === 'ready' && data?.status === 'READY') {
        const first = songs[0]
        return {
            title: '이번 주 디깅',
            text: `${data.total}곡 중 ${data.remaining}곡이 남았습니다.`,
            heard: data.total - data.remaining,
            total: data.total,
            songs,
            next: first,
            rowTitle: first ? `${first.title} · ${first.artist}` : '이번 주 디깅',
            rowText: first ? `이번 주 디깅 · ${data.remaining}곡 남음` : `${data.remaining}곡 남음`,
            action: data.remaining === data.total ? '디깅 시작' : '이어서 듣기',
            to: '/dig/weekly',
        }
    }
    if (state === 'ready' && data?.status === 'DONE') {
        const saved = data.saved ?? 0
        const rated = data.rated ?? 0
        return {
            title: '이번 주 디깅을 모두 들었습니다',
            // 들은 결과 → 다음에 할 일 → 단추 순. 담거나 평가한 곡이 없으면 결과는 생략
            text: saved + rated > 0 ? weeklyCountLine(data.total, saved, rated) : '',
            detail: resume ? resume.line : '내 취향으로 고른 곡을 이어서 들어 보세요.',
            songs: next.songs,
            picking: next.loading,
            rowTitle: resume ? '하던 디깅' : '내 취향 디깅',
            rowText: resume ? resume.row : '이번 주는 모두 들었습니다. 이어서 들어 보세요.',
            action: resume ? resume.action : '내 취향으로 디깅하기',
            to: '/dig',
        }
    }
    return {
        title: '디깅',
        text: resume ? resume.line : '모르는 곡을 30초씩 듣고 넘기거나 담아 보세요.',
        songs: [],
        rowTitle: resume ? '하던 디깅' : '디깅',
        rowText: resume ? resume.row : '모르는 곡을 30초씩 들어 보세요',
        action: resume ? resume.action : '디깅 시작',
        to: '/dig',
    }
}

const sizedCover = (url, size) => url?.replace('100x100', `${size}x${size}`)

function CoverFan({ songs, size = 400 }) {
    return (
        <div aria-hidden="true" className="relative aspect-square w-full">
            {songs.slice(1, 3).map((song, index) => (
                <CoverArt
                    key={song.itunesTrackId}
                    src={sizedCover(song.imageUrl, size)}
                    shadow=""
                    className={`absolute inset-0 w-full ${FAN_BACK[index]}`}
                />
            )).reverse()}
            <CoverArt src={sizedCover(songs[0].imageUrl, size)} priority shadow="mb-cover-lift-head" className="absolute inset-0 w-full" />
        </div>
    )
}

// lg 미만은 낮은 카드. 주소창이 보이는 작은 폰에서도 첫 화면에 인기 곡이 걸리도록 높이를 104px로 묶음.
// 주 단추는 위의 '바로 평가하기' 하나라 여기는 옆 칸과 같은 선 단추이고, 카드 전체가 링크라 이름은 낭독기에만
function DigRow({ view }) {
    return (
        <section aria-labelledby="home-dig">
            <h2 id="home-dig" className="sr-only">{view.title}</h2>
            <Link
                to={view.to}
                className="mb-tap grid min-h-[104px] max-w-[520px] grid-cols-[80px_minmax(0,1fr)_44px] items-center gap-3.5 rounded-2xl bg-mb-on-cover-hover p-4 hover:bg-mb-surface-3"
            >
                {view.songs[0] ? (
                    <span className="block w-[72px]"><CoverFan songs={view.songs} size={200} /></span>
                ) : (
                    <span aria-hidden="true" className="grid h-[72px] w-[72px] place-items-center rounded-[10px] bg-mb-on-cover-hover">
                        {!view.picking && <Disc3 className="h-8 w-8" />}
                    </span>
                )}
                <span className="min-w-0">
                    <span className="block truncate text-body font-bold">{view.rowTitle}</span>
                    <span className="line-clamp-2 text-balance text-sm text-[color:var(--mb-on-cover-2-fill)]">{view.rowText}</span>
                    {view.total > 0 && <Progress view={view} className="mt-2" />}
                </span>
                <span className="grid h-11 w-11 place-items-center rounded-full text-mb-on-cover shadow-[inset_0_0_0_1.5px_var(--mb-on-cover-line)]">
                    <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                    <span className="sr-only">{view.action}</span>
                </span>
            </Link>
        </section>
    )
}

function Progress({ view, className = '' }) {
    return (
        <div aria-hidden="true" className={`h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--mb-on-cover)_22%,transparent)] ${className}`}>
            <div className="h-full rounded-full bg-mb-on-cover" style={{ width: `${(view.heard / view.total) * 100}%` }} />
        </div>
    )
}

function DigCard({ view }) {
    const hasCovers = view.songs.length > 0
    // 고르는 동안 같은 크기의 빈 칸으로 자리를 잡아 글이 옆으로 밀리지 않게 함
    const coverSlot = hasCovers || view.picking
    return (
        <section aria-labelledby="home-dig" className={coverSlot ? 'grid grid-cols-[160px_minmax(0,1fr)] items-center gap-9 xl:grid-cols-[200px_minmax(0,1fr)] xl:gap-12' : ''}>
            {hasCovers && <CoverFan songs={view.songs} />}
            {!hasCovers && view.picking && <div aria-hidden="true" className="aspect-square w-full rounded-[10px] bg-mb-on-cover-hover" />}
            <div className="min-w-0">
                <h2 id="home-dig" className="text-stat font-extrabold tracking-[-0.02em]">{view.title}</h2>
                <div className="mt-1 space-y-1 text-balance text-body text-mb-on-cover-2">
                    {view.text && <p>{view.text}</p>}
                    {view.detail && <p>{view.detail}</p>}
                </div>
                {view.total > 0 && <Progress view={view} className="mt-3.5" />}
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

// 홈 머리의 이번 주 디깅. 읽는 동안 낮은 카드는 같은 높이의 빈 카드, 옆 칸은 왼쪽 글이 높이를 정하므로 빈칸
export default function HomeDig({ summary, next, compact }) {
    const { user } = useAuth()
    if (summary.state === 'loading') {
        return <div aria-busy="true" className={compact ? 'h-[104px] max-w-[520px] rounded-2xl bg-mb-on-cover-hover' : undefined} />
    }
    const record = readDigResume(user?.id)
    const view = digView(summary, next, record?.index > 0 ? record.session.cards.length - record.index : 0)
    return compact ? <DigRow view={view} /> : <DigCard view={view} />
}
