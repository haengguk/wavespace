import { RUN_STATUS_LABELS, RUN_STRIP_ORDER, runStripSummary } from '../jobLabels'

export const RUN_SLOTS = 20

// 성공은 물러난 회색, 부분 성공은 경고 호박, 실패만 위험 빨강. 건너뜀은 아무것도 안 한 실행이라 반 높이로 색 말고 모양으로도 구분
const CELL = {
    SUCCEEDED: { fill: 'var(--mb-viz-quiet)', half: false },
    PARTIAL: { fill: 'var(--mb-viz-warn)', half: false },
    FAILED: { fill: 'var(--mb-danger)', half: false },
    SKIPPED: { fill: 'var(--mb-viz-muted)', half: true },
}

function Cell({ status }) {
    const cell = CELL[status] ?? CELL.SKIPPED
    return <span className={`w-1.5 rounded-[2px] ${cell.half ? 'h-1/2' : 'h-full'}`} style={{ background: cell.fill }} />
}

// 끝난 실행의 최근 20회. 오래된 것부터 왼쪽, 빈 자리는 왼쪽에 회색 홈으로 남겨 행마다 오른쪽 끝이 최신
export default function RunStrip({ runs, className = '' }) {
    const shown = runs.slice(-RUN_SLOTS)
    return (
        <span role="img" aria-label={runStripSummary(shown)} className={`flex h-3.5 items-end gap-0.5 ${className}`}>
            {Array.from({ length: RUN_SLOTS - shown.length }, (_, index) => (
                <span key={`empty-${index}`} className="h-full w-1.5 rounded-[2px] bg-[var(--mb-viz-track)]" />
            ))}
            {shown.map((run, index) => <Cell key={index} status={run.status} />)}
        </span>
    )
}

// 페이지에 한 번. 색과 높이가 무엇인지
export function RunStripLegend({ className = '' }) {
    return (
        <p className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-mb-text-2 ${className}`}>
            <span>최근 {RUN_SLOTS}회 실행</span>
            {RUN_STRIP_ORDER.map((status) => (
                <span key={status} className="inline-flex items-center gap-1.5">
                    <span aria-hidden="true" className="flex h-3.5 items-end"><Cell status={status} /></span>
                    {RUN_STATUS_LABELS[status]}
                </span>
            ))}
        </p>
    )
}
