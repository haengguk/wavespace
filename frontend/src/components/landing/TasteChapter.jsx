import { useMemo } from 'react'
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
function TasteCompare({ tracks, inView }) {
    const rows = useMemo(() => distinctArtists(tracks, PAIRS.length).map((track, index) => {
        const [mine, theirs] = PAIRS[index]
        return { track, mine, theirs, gap: Math.abs(mine - theirs) }
    }), [tracks])
    const averageGap = rows.length > 0 ? rows.reduce((sum, row) => sum + row.gap, 0) / rows.length : 0
    const target = Math.round(100 - (averageGap / ZERO_MATCH_GAP) * 100)
    const percent = useCountUp(target, inView && rows.length > 0)

    return (
        <div className="rounded-[22px] bg-white p-4 sm:p-7">
            <table className="w-full table-fixed text-[14px] sm:text-[15px]">
                <caption className="pb-4 text-left text-[15px] font-bold text-mb-text">
                    {POST.author}님과 같이 평가한 아티스트 {rows.length}팀
                </caption>
                <thead>
                    <tr className="text-[14px] font-semibold text-mb-text-2">
                        <th scope="col" className="pb-2 text-left font-semibold">아티스트</th>
                        {/* 휴대폰은 아바타를 빼 아티스트 이름 칸을 넓힘 */}
                        <th scope="col" className="w-[50px] pb-2 text-right font-semibold sm:w-[76px]">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="hidden sm:inline-flex"><Avatar name="나" size={22} /></span>
                                나
                            </span>
                        </th>
                        <th scope="col" className="w-[66px] pb-2 text-right font-semibold sm:w-[104px]">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="hidden sm:inline-flex"><Avatar name={POST.author} size={22} /></span>
                                {POST.author}
                            </span>
                        </th>
                        <th scope="col" className="w-[40px] pb-2 text-right font-semibold sm:w-[56px]">차이</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(({ track, mine, theirs, gap }) => (
                        <tr key={track.artist} className="border-t border-[#e8e8ed]">
                            <th scope="row" className="py-2.5 text-left font-semibold text-mb-text">
                                <span className="flex min-w-0 items-center gap-2.5">
                                    <LandingCover src={track.cover} px={100} className="hidden size-9 shrink-0 rounded-[8px] sm:block" />
                                    <span className="min-w-0 break-words leading-snug">{track.artist}</span>
                                </span>
                            </th>
                            <td className="py-2.5 text-right font-semibold text-mb-text"><StarValue value={mine} /></td>
                            <td className="py-2.5 text-right font-semibold text-mb-text"><StarValue value={theirs} /></td>
                            <td className="py-2.5 text-right font-semibold tabular-nums text-mb-text-2">{formatGap(gap)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="mt-4 flex items-end justify-between gap-4 border-t border-[#e8e8ed] pt-5">
                <div>
                    <p className="text-[14px] font-semibold text-mb-text-2">별점 차 평균</p>
                    <p className="mt-1 text-[20px] font-extrabold tabular-nums text-mb-text">{averageGap.toFixed(1)}점</p>
                </div>
                <div className="text-right">
                    <p className="text-[14px] font-semibold text-mb-text-2">취향 일치</p>
                    <p className="text-[44px] font-extrabold leading-none tracking-[-0.03em] text-mb-text tabular-nums">{percent}%</p>
                </div>
            </div>
            <div aria-hidden="true" className="mt-4 h-2 overflow-hidden rounded-full bg-[#e8e8ed]">
                <div className="h-full rounded-full bg-mb-text" style={{ width: `${percent}%` }} />
            </div>
        </div>
    )
}

// 취향 이웃 소개 장. 일치율이 어디서 나오는지 표로 먼저 보이고, 화면에 들어오면 숫자가 오름
export default function TasteChapter({ tracks }) {
    const [ref, inView] = useInView({ threshold: 0.5 })

    return (
        <section id="taste" aria-labelledby="lv-taste-title" className="scroll-mt-16 px-5 py-24 md:px-10 md:py-36">
            <div className="mx-auto max-w-[1200px]">
                <Reveal as="h2" id="lv-taste-title" className="break-keep text-[34px] font-extrabold leading-[1.15] tracking-[-0.035em] text-mb-text md:text-[56px]">
                    취향이 닮은 사람을,<br />별점이 찾아 줍니다.
                </Reveal>
                <Reveal className="mt-10 grid gap-8 rounded-[32px] bg-[#f5f5f7] p-5 sm:p-8 md:mt-14 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center md:gap-12 md:p-14">
                    <div className="px-2 pt-3 sm:p-0">
                        <h3 className="break-keep text-[24px] font-extrabold leading-[1.3] tracking-[-0.02em] text-mb-text md:text-[28px]">
                            같은 아티스트, 비슷한 별점.
                        </h3>
                        <p className="mt-3 max-w-[28rem] break-keep text-[16px] leading-[1.65] text-[#52525b]">
                            같이 평가한 아티스트가 다섯 팀 이상인 사람과 별점 차이를 견줘 취향 일치도를 계산합니다. 차이가 작을수록 일치율이 높아지고, 닮은 사람의 기록이 나의 다음 곡이 됩니다.
                        </p>
                        <Link
                            to="/members"
                            className="lv-press mt-7 inline-flex h-12 items-center rounded-full bg-[#e8e8ed] px-6 text-[16px] font-bold text-mb-text hover:bg-[#dcdce1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                        >
                            회원 둘러보기
                        </Link>
                    </div>
                    <div ref={ref}>
                        <TasteCompare tracks={tracks} inView={inView} />
                        <p className="mt-3 px-2 text-[14px] text-mb-text-2 sm:px-0">이름과 별점은 예시입니다. 일치율은 실제 계산 방식으로 구했습니다.</p>
                    </div>
                </Reveal>
            </div>
        </section>
    )
}
