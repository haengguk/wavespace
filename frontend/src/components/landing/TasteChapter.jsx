import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import Avatar from '../ui/Avatar'
import LandingCover from './LandingCover'
import { POST } from './landingData'
import useCountUp from './useCountUp'
import useInView from './useInView'
import Reveal from './Reveal'

// 예시 별점(나, 상대). 실제 계산과 같게 '같이 평가한 아티스트 5팀 이상', 일치율 = 100 - 별점 차 평균 ÷ 2.5 × 100
const PAIRS = [[4.5, 4.5], [4, 4.5], [5, 4.5], [3.5, 3.5], [4, 4.5]]
const ZERO_MATCH_GAP = 2.5

const formatStar = (value) => value.toFixed(1)
const formatGap = (value) => (value === 0 ? '0' : String(value))

const distinctArtists = (tracks, size) => {
    const seen = new Set()
    return tracks.filter((track) => {
        if (seen.has(track.artist)) return false
        seen.add(track.artist)
        return true
    }).slice(0, size)
}

function StarValue({ value }) {
    return (
        <span className="inline-flex items-center justify-end gap-1 tabular-nums">
            <Star aria-hidden="true" className="size-3.5 fill-[var(--mb-star)] text-[var(--mb-star)]" />
            {formatStar(value)}
        </span>
    )
}

// 같이 평가한 아티스트마다 두 사람의 별점과 차이를 나란히 보이고, 화면에 들어오면 일치율이 0에서 오름
// 글자를 크게 키운 좁은 화면에서만 표가 칸을 넘음. 그때만 가로로 밀 수 있는 칸이 되고 키보드 초점도 받음
function useOverflowX() {
    const ref = useRef(null)
    const [overflow, setOverflow] = useState(false)
    useEffect(() => {
        const box = ref.current
        if (!box || typeof ResizeObserver === 'undefined') return undefined
        const measure = () => setOverflow(box.scrollWidth > box.clientWidth + 1)
        const observer = new ResizeObserver(measure)
        observer.observe(box)
        if (box.firstElementChild) observer.observe(box.firstElementChild)
        measure()
        return () => observer.disconnect()
    }, [])
    return [ref, overflow]
}

function TasteCompare({ tracks, inView }) {
    const [scrollRef, overflow] = useOverflowX()
    const rows = useMemo(() => distinctArtists(tracks, PAIRS.length).map((track, index) => {
        const [mine, theirs] = PAIRS[index]
        return { track, mine, theirs, gap: Math.abs(mine - theirs) }
    }), [tracks])
    const averageGap = rows.length > 0 ? rows.reduce((sum, row) => sum + row.gap, 0) / rows.length : 0
    const target = Math.round(100 - (averageGap / ZERO_MATCH_GAP) * 100)
    const percent = useCountUp(target, inView && rows.length > 0)

    return (
        <div className="mb-tile rounded-[28px] p-4 sm:p-7">
            {/* 열 폭을 고정하지 않고 숫자 열은 내용만큼(w-[1%] + 줄바꿈 없음), 이름 열이 나머지를 받아 줄바꿈. 글자를 키워도 칸끼리 겹치지 않고, 그래도 넘치면 표만 가로 스크롤 */}
            <div
                ref={scrollRef}
                className="-mx-1 overflow-x-auto px-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                tabIndex={overflow ? 0 : undefined}
                role={overflow ? 'region' : undefined}
                aria-label={overflow ? '취향 비교 표, 가로로 밀어 볼 수 있음' : undefined}
            >
                <table className="w-full text-sm sm:text-body">
                    <caption className="pb-4 text-left text-body font-bold text-mb-text">
                        {POST.author}님과 같이 평가한 아티스트 {rows.length}팀
                    </caption>
                    <thead>
                        <tr className="text-sm font-semibold text-mb-text-2">
                            <th scope="col" className="pb-2 text-left font-semibold">아티스트</th>
                            {/* 휴대폰은 아바타를 빼 아티스트 이름 칸을 넓힘 */}
                            <th scope="col" className="w-[1%] whitespace-nowrap pb-2 pl-3 text-right font-semibold sm:pl-5">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="hidden sm:inline-flex"><Avatar name="나" size={22} /></span>
                                    나
                                </span>
                            </th>
                            <th scope="col" className="w-[1%] whitespace-nowrap pb-2 pl-3 text-right font-semibold sm:pl-5">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="hidden sm:inline-flex"><Avatar name={POST.author} size={22} /></span>
                                    {POST.author}
                                </span>
                            </th>
                            <th scope="col" className="w-[1%] whitespace-nowrap pb-2 pl-3 text-right font-semibold sm:pl-5">차이</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(({ track, mine, theirs, gap }) => (
                            <tr key={track.artist} className="border-t border-mb-border">
                                <th scope="row" className="py-2.5 text-left font-semibold text-mb-text">
                                    <span className="flex min-w-0 items-center gap-2.5">
                                        <LandingCover src={track.cover} px={100} className="hidden size-9 shrink-0 rounded-[8px] sm:block" />
                                        <span className="min-w-0 break-words leading-snug">{track.artist}</span>
                                    </span>
                                </th>
                                <td className="whitespace-nowrap py-2.5 pl-3 text-right font-semibold text-mb-text sm:pl-5"><StarValue value={mine} /></td>
                                <td className="whitespace-nowrap py-2.5 pl-3 text-right font-semibold text-mb-text sm:pl-5"><StarValue value={theirs} /></td>
                                <td className="whitespace-nowrap py-2.5 pl-3 text-right font-semibold tabular-nums text-mb-text-2 sm:pl-5">{formatGap(gap)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="mt-4 flex items-end justify-between gap-4 border-t border-mb-border pt-5">
                <div>
                    <p className="text-sm font-semibold text-mb-text-2">별점 차 평균</p>
                    <p className="mt-1 text-section font-extrabold tabular-nums text-mb-text">{averageGap.toFixed(1)}점</p>
                </div>
                <div className="text-right">
                    <p className="text-sm font-semibold text-mb-text-2">취향 일치</p>
                    <p className="text-display-lg font-extrabold leading-none tracking-[-0.03em] text-mb-text tabular-nums">{percent}%</p>
                </div>
            </div>
            {/* 빈 칸은 회색 면 위에서도 보이도록 차트 트랙 색 */}
            <div aria-hidden="true" className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--mb-viz-track)]">
                <div className="h-full rounded-full bg-mb-text" style={{ width: `${percent}%` }} />
            </div>
        </div>
    )
}

// 취향 이웃 소개 장. 앞 두 장(좌우 나눔)과 달리 가운데 한 줄로 쌓아 표를 넓게. 화면에 들어오면 일치율이 오름.
// 실제 계산은 같이 평가한 아티스트 5팀 이상이 조건이라, 순위에서 서로 다른 아티스트 5팀을 못 채우면 표를 빼고 설명과 둘러보기만
export default function TasteChapter({ tracks, status = 'ready' }) {
    const [ref, inView] = useInView({ threshold: 0.5 })
    const complete = useMemo(() => distinctArtists(tracks, PAIRS.length).length === PAIRS.length, [tracks])
    const waiting = !complete && status === 'loading'

    return (
        <section id="taste" aria-labelledby="lv-taste-title" className="scroll-mt-16 px-5 py-24 md:px-10 md:py-36">
            <div className="mx-auto max-w-[720px] text-center">
                <Reveal as="h2" id="lv-taste-title" className="break-keep text-display-sm font-extrabold leading-[1.15] tracking-[-0.035em] text-mb-text md:text-display-xl">
                    취향이 닮은 사람을,<br />별점이 찾아 줍니다.
                </Reveal>
                <p className="mx-auto mt-5 max-w-[34rem] break-keep text-lead leading-[1.65] text-mb-text-2">
                    같이 평가한 아티스트가 다섯 팀 이상인 사람과 별점 차이를 견줘 취향 일치도를 계산합니다. 차이가 작을수록 일치율이 높아지고, 닮은 사람의 기록이 나의 다음 곡이 됩니다.
                </p>
                <Reveal className="mt-10 text-left md:mt-14">
                    {/* 관찰 대상은 표가 늦게 붙어도 처음부터 있어야 하므로 자리 칸에 둠 */}
                    <div ref={ref}>
                        {complete && <TasteCompare tracks={tracks} inView={inView} />}
                        {waiting && <div aria-hidden="true" className="mb-tile h-[520px] rounded-[28px] motion-safe:animate-pulse" />}
                    </div>
                    <div className={`mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 ${complete ? 'justify-between' : 'justify-center'}`}>
                        {complete && <p className="text-sm text-mb-text-2">이름과 별점은 예시입니다. 일치율은 실제 계산 방식으로 구했습니다.</p>}
                        <Link
                            to="/members"
                            className="lv-press inline-flex h-11 items-center rounded-full bg-mb-surface-2 px-5 text-body font-bold text-mb-text hover:bg-mb-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                        >
                            회원 둘러보기
                        </Link>
                    </div>
                </Reveal>
            </div>
        </section>
    )
}
