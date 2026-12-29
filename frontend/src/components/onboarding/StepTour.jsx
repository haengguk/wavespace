import { Play, Star } from 'lucide-react'
import { Button, RatingStars } from '../ui'
import { coverAt } from '../../utils/coverUrl'

// 커버 부채에서 가운데부터 좌우로 번갈아 채우는 칸
const ARC_SLOTS = [0, -1, 1, -2, 2]
// 쇼케이스 그림은 실제 글·평가를 긁어오지 않는 정해진 예시. 표지만 공개 인기 곡에서 빌림
// 0.5점부터 5점까지 열 칸. 평균 약 4.3, 0표 칸(0.5·1·2점)은 회색 바닥선으로 보임
const SAMPLE_DISTRIBUTION = [0, 0, 1, 0, 2, 3, 9, 14, 24, 22]
const SAMPLE_REVIEW = '후렴에서 터지는 기타가 하루 종일 맴돌아요.'
const SAMPLE_POST = { title: '비 오는 날 틀어 두기 좋은 곡', body: '창문 열어 두고 들으면 하루가 조금 조용해져요.' }
const SAMPLE_LIST = { title: '출근길에 듣는 브릿팝', count: 12 }

// 회색 타일 안의 흰 평면 카드. 그림자·테두리 없이 면 색으로만 구분
const PANEL = 'rounded-xl bg-mb-surface px-3.5 py-2.5'
const EDGE = 'outline outline-1 outline-offset-[-1px] outline-black/[0.08]'

const big = (url) => coverAt(url, 300)

// 그림 칸(장식, 읽지 않음) 아래에 기능 이름·설명과 이동 단추. 이동하면 온보딩을 마치고 그 화면으로
function FeatureCard({ title, description, linkLabel, to, onLeave, children }) {
    return (
        <li className="flex min-w-0 flex-col rounded-[20px] bg-mb-surface-2 p-4 xl:px-5">
            <div aria-hidden="true" className="flex min-h-[var(--shot)] flex-1 flex-col justify-center overflow-hidden [container-type:inline-size]">
                {children}
            </div>
            <div className="mt-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-title font-semibold text-mb-text xl:text-lead">{title}</h2>
                    <p className="mt-0.5 text-balance break-keep text-sm leading-snug text-mb-text-2">{description}</p>
                </div>
                <Button
                    variant="secondary"
                    size="sm"
                    className="shrink-0 !bg-mb-surface-3 px-4 hover:!bg-[var(--mb-fill-deep)]"
                    to={to}
                    onClick={(event) => {
                        event.preventDefault()
                        onLeave(to)
                    }}
                >
                    {linkLabel}
                </Button>
            </div>
        </li>
    )
}

// 곡 상세·프로필 RatingHistogram과 같은 세로 막대·회색 바닥선·축 이름. 그림이라 툴팁·초점은 없음
function SampleHistogram() {
    const max = Math.max(...SAMPLE_DISTRIBUTION)
    return (
        <div>
            <div className="flex h-[calc(var(--shot)*0.25)] items-end gap-1">
                {SAMPLE_DISTRIBUTION.map((count, index) => (
                    <span
                        key={index}
                        className={`flex-1 ${count === 0 ? 'h-[3px] rounded-sm bg-[var(--mb-fill-deep)]' : 'rounded-t bg-mb-star'}`}
                        style={count === 0 ? undefined : { height: `${Math.max((count / max) * 100, 8)}%` }}
                    />
                ))}
            </div>
            <div className="mt-0.5 flex justify-between text-sm leading-5 text-mb-text-2">
                <span className="inline-flex items-center gap-0.5">0.5<Star className="h-3 w-3 fill-current" /></span>
                <span className="inline-flex items-center gap-0.5">5<Star className="h-3 w-3 fill-current" /></span>
            </div>
        </div>
    )
}

// 디깅: 커버 부채(모양은 index.css .mb-cover-arc)와 가운데 곡을 30초 듣는 모습
function DigShowcase({ songs }) {
    const current = songs[0]
    if (!current) return null
    return (
        <div className="flex flex-col gap-2">
            <div className="mb-cover-arc" style={{ '--size': 'min(calc(var(--shot) * 0.63), 36cqw)' }}>
                {ARC_SLOTS.slice(0, songs.length).map((slot, index) => (
                    <img
                        key={slot}
                        src={big(songs[index].imageUrl)}
                        alt=""
                        decoding="async"
                        style={{ '--i': slot, '--d': Math.abs(slot) }}
                        className={`rounded-[10px] bg-mb-surface-3 object-cover ${EDGE}`}
                    />
                ))}
            </div>
            <div className={`${PANEL} py-2`}>
                <div className="flex items-baseline gap-2">
                    <p className="min-w-0 flex-1 truncate text-sm font-semibold text-mb-text">{current.title}</p>
                    <span className="shrink-0 text-sm tabular-nums text-mb-text-2">0:12 / 0:30</span>
                </div>
                <div className="mb-1 mt-1.5 h-1 overflow-hidden rounded-full bg-mb-surface-3">
                    <div className="h-full w-[40%] rounded-full bg-mb-text" />
                </div>
            </div>
        </div>
    )
}

function ReviewShowcase({ cover }) {
    return (
        <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3.5">
                {cover && <img src={big(cover)} alt="" className={`h-[calc(var(--shot)*0.51)] w-[calc(var(--shot)*0.51)] shrink-0 -rotate-3 rounded-[10px] object-cover ${EDGE}`} />}
                <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                        <span className="text-stat font-bold leading-none tabular-nums text-mb-text">4.3</span>
                        <RatingStars value={4.3} size="compact" />
                    </div>
                    <SampleHistogram />
                </div>
            </div>
            <div className={PANEL}>
                <p className="text-sm font-semibold leading-snug text-mb-text">{SAMPLE_REVIEW}</p>
            </div>
        </div>
    )
}

function PostShowcase({ song }) {
    return (
        <div className={`${PANEL} py-3`}>
            <p className="truncate text-title font-semibold text-mb-text">{SAMPLE_POST.title}</p>
            <p className="mt-0.5 text-sm leading-snug text-mb-text-2">{SAMPLE_POST.body}</p>
            {song && (
                <div className="mt-2.5 flex items-center gap-3 rounded-lg bg-mb-surface-2 p-2 pr-2.5">
                    <img src={big(song.imageUrl)} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold leading-5 text-mb-text">{song.title}</p>
                        <p className="truncate text-sm leading-5 text-mb-text-2">{song.artist} · 곡</p>
                    </div>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mb-text text-white">
                        <Play className="h-3.5 w-3.5 translate-x-px fill-current" />
                    </span>
                </div>
            )}
        </div>
    )
}

// 리스트 표지 다섯 장을 카드 폭에 맞춰 겹쳐 펼침. 칸 폭이 바뀌어도 양끝이 맞도록 겹침 간격만 변함, 첫 장이 맨 위
function ListShowcase({ covers }) {
    const shown = covers.slice(0, 5)
    const last = Math.max(shown.length - 1, 1)
    return (
        <div>
            <div className="relative h-[var(--cover)] [--cover:min(calc(var(--shot)*0.51),36cqw)]">
                {shown.map((cover, index) => (
                    <img
                        key={`${cover}-${index}`}
                        src={big(cover)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        style={{ left: `calc(${index} * (100% - var(--cover)) / ${last})`, zIndex: shown.length - index }}
                        className="absolute top-0 h-[var(--cover)] w-[var(--cover)] rounded-lg bg-mb-surface-3 object-cover ring-2 ring-mb-surface-2"
                    />
                ))}
            </div>
            <p className="mt-3 truncate text-title font-semibold text-mb-text">{SAMPLE_LIST.title}</p>
            <p className="text-sm text-mb-text-2">곡 {SAMPLE_LIST.count}개</p>
        </div>
    )
}

// 그림 칸 높이(--shot). 1024px부터 두 줄이 화면을 채우도록, 위아래 줄·여백과 카드의 글 줄을 뺀 높이의 절반까지 커지고 그림 크기도 함께 커짐
const GRID = 'grid auto-rows-fr grid-cols-1 gap-3 [--shot:164px] sm:grid-cols-2 lg:[--shot:clamp(164px,calc((100dvh-var(--mb-player-h)-180px)/2-108px),250px)]'

// popular: 커버가 서로 다른 인기 곡. 카드끼리 같은 커버가 나오지 않도록 나눠 씀
export default function StepTour({ popular, onLeave }) {
    return (
        <ul aria-label="둘러볼 곳" className={GRID}>
            <FeatureCard title="디깅" description="모르는 곡을 30초씩 듣고 골라 보세요" linkLabel="디깅 시작" to="/dig" onLeave={onLeave}>
                <DigShowcase songs={popular.slice(7, 7 + ARC_SLOTS.length)} />
            </FeatureCard>
            <FeatureCard title="곡 리뷰와 별점" description="별점 분포와 한 줄 평을 한눈에" linkLabel="음악 찾기" to="/songs" onLeave={onLeave}>
                <ReviewShowcase cover={popular[0]?.imageUrl} />
            </FeatureCard>
            <FeatureCard title="커뮤니티" description="곡을 첨부해 이야기해 보세요" linkLabel="커뮤니티" to="/community" onLeave={onLeave}>
                <PostShowcase song={popular[1]} />
            </FeatureCard>
            <FeatureCard title="나중에 듣기와 리스트" description="마음에 든 곡을 묶어 보세요" linkLabel="리스트" to="/lists" onLeave={onLeave}>
                <ListShowcase covers={popular.slice(2, 7).map((song) => song.imageUrl)} />
            </FeatureCard>
        </ul>
    )
}
