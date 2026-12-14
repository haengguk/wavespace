import { useState } from 'react'
import { adminStatsUrl } from '../../../api/admin'
import { useRetainedData } from '../../../hooks/useRetainedData'
import { DEFAULT_RANGE, RANGE_OPTIONS } from '../../../utils/adminStats'
import { SegmentedControl, Skeleton } from '../../ui'
import SummaryPanel from '../SummaryPanel'
import ChartCard from '../charts/ChartCard'
import Heatmap from '../charts/Heatmap'
import KpiCard, { KpiGrid } from '../charts/KpiCard'
import { bucketLabel } from '../charts/timeSeries'
import { Kept, SectionError } from '../overview/OverviewSections'
import { auditActionLabel } from '../auditLabels'

const OPEN_KEY = 'wavespace_admin_audit_summary'

// 처음·가운데·끝 칸에만 날짜(시간 축과 같은 규칙)
const marksOf = (count) => (count <= 2 ? [...Array(count).keys()] : [0, Math.floor((count - 1) / 2), count - 1])

// 기간 안에 한 번이라도 있었던 조치만 줄로. 줄 순서는 조치 종류 순서 그대로
function ActionsCard({ data }) {
    const rows = data.actions.filter((series) => series.points.some((point) => point.value > 0))
    const dates = data.actions[0]?.points.map((point) => point.date) ?? []
    const columnLabels = dates.map((date) => bucketLabel(date, data.unit))
    return (
        <ChartCard title="조치 구성" meta={data.unit === 'WEEK' ? '주별' : '날짜별'} table={rows.length > 0}>
            {rows.length === 0 ? (
                <p className="py-6 text-center text-sm text-mb-text-2">이 기간에 남은 관리 기록이 없습니다</p>
            ) : (
                <Heatmap
                    title="조치 구성"
                    cells={rows.map((series) => series.points.map((point) => point.value))}
                    rowLabels={rows.map((series) => auditActionLabel(series.action))}
                    columnLabels={columnLabels}
                    columnMarks={marksOf(dates.length)}
                    noun="건"
                    rowHeading="조치"
                    cellLabel={(row, column) => `${auditActionLabel(rows[row].action)} ${columnLabels[column]}`}
                    startAtEnd
                />
            )}
        </ChartCard>
    )
}

function SummaryBody({ range }) {
    const result = useRetainedData(adminStatsUrl('audit', { range }), 'Failed to fetch audit stats')
    if (result.error) return <SectionError message="관리 기록 요약을 불러오지 못했습니다." onRetry={result.retry} />
    if (!result.data) {
        return (
            <div aria-busy="true">
                <Skeleton height={112} borderRadius={18} />
                <Skeleton height={220} borderRadius={18} containerClassName="mt-3 block" />
            </div>
        )
    }
    const data = result.data
    const compareLabel = `이전 ${data.range.days}일`
    return (
        <Kept busy={result.busy}>
            <KpiGrid columns={3}>
                <KpiCard label="조치" value={data.total.value} previous={data.total.previous} unit="건" compareLabel={compareLabel} />
                <KpiCard label="정지" value={data.suspensions.value} previous={data.suspensions.previous} unit="건" compareLabel={compareLabel} />
                <KpiCard
                    label="모든 기기 로그아웃"
                    value={data.sessionRevokes.value}
                    previous={data.sessionRevokes.previous}
                    unit="건"
                    compareLabel={compareLabel}
                />
            </KpiGrid>
            <div className="mt-3">
                <ActionsCard data={data} />
            </div>
        </Kept>
    )
}

// 관리 기록 목록 위 접히는 요약. 운영자가 적어 "누가"보다 "무엇을 얼마나"만
export default function AuditSummary({ className = '' }) {
    const [range, setRange] = useState(DEFAULT_RANGE)
    return (
        <SummaryPanel
            storageKey={OPEN_KEY}
            className={className}
            actions={(
                <SegmentedControl label="요약 기간" items={RANGE_OPTIONS} value={range} onChange={setRange} className="w-full sm:w-auto" />
            )}
        >
            <SummaryBody range={range} />
        </SummaryPanel>
    )
}
