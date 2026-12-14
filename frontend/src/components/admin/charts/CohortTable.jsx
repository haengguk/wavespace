import { INTENSITY_STEPS, formatMonthDay, intensityColor, intensityStep } from '../../../utils/adminStats'
import { CELL_EDGE } from './vizColors'

const WEEKS = [1, 2, 3, 4, 5, 6, 7]
const LEGEND = ['0%', '15% 미만', '30% 미만', '50% 미만', '50% 이상']

// cohorts: [{ week, size, cells: [{ k, returned, ratio }] }]. 오지 않은 주와 기록 전 주는 셀이 없어 빈칸.
// 색은 보조이고 숫자를 늘 적음. 분모가 10 미만이면 비율 대신 n/N.
// 좁은 화면에서는 표만 가로로 넘기고 가입 주 열은 고정. 고정 열은 감싼 회색 타일과 같은 색, 칸 사이 틈으로 넘어간 색이 비치지 않도록 같은 색 외곽선
export default function CohortTable({ cohorts }) {
    return (
        <div>
            {/* 휴대폰 Chrome이 넘기는 칸 안 표 폭까지 문서 폭으로 잡아 화면 전체가 517px로 밀리던 문제 차단 */}
            <div className="overflow-x-auto [contain:paint]">
                <table className="w-full min-w-[34rem] border-separate border-spacing-0.5 text-sm tabular-nums">
                    <caption className="sr-only">가입 주별로 1~7주째 각 주에 다시 방문한 회원</caption>
                    <thead>
                        <tr className="text-mb-text-2">
                            <th scope="col" className="sticky left-0 z-[1] bg-[var(--mb-fill)] outline outline-2 outline-[var(--mb-fill)] py-2 pr-2 text-left font-normal">가입 주</th>
                            <th scope="col" className="py-2 pr-2 text-right font-normal">가입</th>
                            {WEEKS.map((k) => (
                                <th key={k} scope="col" className="w-[11%] py-2 text-center font-normal">{k}주 후</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {cohorts.map((cohort) => {
                            const cells = new Map(cohort.cells.map((cell) => [cell.k, cell]))
                            return (
                                <tr key={cohort.week}>
                                    <th scope="row" className="sticky left-0 z-[1] whitespace-nowrap bg-[var(--mb-fill)] outline outline-2 outline-[var(--mb-fill)] py-2 pr-2 text-left font-normal text-mb-text">{formatMonthDay(cohort.week)}</th>
                                    <td className="py-2 pr-2 text-right text-mb-text-2">{cohort.size}명</td>
                                    {/* 가입이 없는 주는 0/0을 일곱 번 늘어놓지 않고 한 줄로 */}
                                    {cohort.size === 0 && (
                                        <td colSpan={WEEKS.length} className="h-11 pl-2 text-left text-mb-text-2">가입 없음</td>
                                    )}
                                    {cohort.size > 0 && WEEKS.map((k) => {
                                        const cell = cells.get(k)
                                        if (!cell) {
                                            return <td key={k} className="h-11 rounded-sm"><span className="sr-only">기록 없음</span></td>
                                        }
                                        const step = intensityStep(cell.returned / cohort.size)
                                        return (
                                            <td
                                                key={k}
                                                className={`h-11 rounded-sm text-center ${CELL_EDGE} ${step === INTENSITY_STEPS.length - 1 ? 'text-mb-accent-ink' : 'text-mb-text'}`}
                                                style={{ background: intensityColor(step) }}
                                            >
                                                {cell.ratio == null ? `${cell.returned}/${cohort.size}` : `${Math.round(cell.ratio * 100)}%`}
                                            </td>
                                        )
                                    })}
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
            <div aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mb-text-2">
                {INTENSITY_STEPS.map((_, step) => (
                    <span key={step} className="inline-flex items-center gap-1.5">
                        <span className={`h-3.5 w-3.5 rounded-sm ${CELL_EDGE}`} style={{ background: intensityColor(step) }} />
                        {LEGEND[step]}
                    </span>
                ))}
            </div>
        </div>
    )
}
