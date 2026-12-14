import { RatingHistogram } from '../../ui'
import ChartCard, { ChartTable } from '../charts/ChartCard'
import Heatmap from '../charts/Heatmap'
import SegmentBar from '../charts/SegmentBar'
import StackedBars from '../charts/StackedBars'
import { seriesStats } from '../charts/timeSeries'
import { categoryTone } from '../charts/vizColors'
import { REVIEW_TARGET_LABELS, formatCount } from '../../../utils/adminStats'
import { fixedParts } from './overviewParts'

// 범주 색은 항목을 따라감. 순서는 고정이라 기간이 바뀌어도 같은 항목은 같은 색
const CONTENT_SERIES = [
    { key: 'reviews', label: '평가·리뷰' },
    { key: 'posts', label: '글' },
    { key: 'comments', label: '댓글' },
    { key: 'lists', label: '리스트' },
]

export function ContentFlowCard({ trends }) {
    const series = CONTENT_SERIES.map((item, index) => ({ ...item, tone: categoryTone(index), points: trends.series[item.key] }))
    const total = series.reduce((sum, item) => sum + seriesStats(item.points).total, 0)
    return (
        <ChartCard title="콘텐츠 생성" meta={total > 0 ? `${formatCount(total)}개` : null} table={total > 0}>
            <StackedBars
                title="콘텐츠 생성"
                series={series}
                unit={trends.unit}
                noun="개"
                periodLabel={`최근 ${trends.range.days}일`}
                emptyText="이 기간에 만든 콘텐츠가 없습니다"
                height={200}
            />
        </ChartCard>
    )
}

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

const HOURS = Array.from({ length: 24 }, (_, hour) => `${hour}시`)

const HOUR_MARKS = [0, 6, 12, 18]

export function ActivityHoursCard({ activity }) {
    const { cells, total } = activity
    const peak = cells.reduce((best, values, row) => values.reduce(
        (acc, value, column) => (value > acc.value ? { row, column, value } : acc), best), { row: 0, column: 0, value: 0 })
    return (
        <ChartCard
            title="활동 시간대"
            meta={total > 0 ? `평가·글·댓글 ${formatCount(total)}건` : null}
            note={peak.value > 0 && `가장 많은 때는 ${WEEKDAYS[peak.row]}요일 ${peak.column}시 (${formatCount(peak.value)}건)`}
            table={total > 0}
        >
            {total === 0
                ? <p className="py-6 text-center text-sm text-mb-text-2">이 기간에 남긴 평가·글·댓글이 없습니다</p>
                : (
                    <Heatmap
                        title="요일·시간별 활동"
                        cells={cells}
                        rowLabels={WEEKDAYS}
                        columnLabels={HOURS}
                        columnMarks={HOUR_MARKS}
                        noun="건"
                        rowHeading="요일"
                        cellLabel={(row, column) => `${WEEKDAYS[row]}요일 ${column}시`}
                    />
                )}
        </ChartCard>
    )
}

const REVIEW_TARGET_ORDER = ['SONG', 'ALBUM', 'ARTIST']

// 같은 기간 평가의 대상과 별점을 한 카드에. 막대 하나뿐인 대상만 따로 두면 카드 아래가 크게 빔.
// 넓은 화면에서는 콘텐츠 생성 옆 1/3 칸이라 위아래로, 그보다 좁아 카드가 한 줄을 다 쓰면 나란히
export function ReviewsCard({ engagement }) {
    const targets = fixedParts(REVIEW_TARGET_ORDER, engagement.reviewTargets, REVIEW_TARGET_LABELS)
    const distribution = engagement.ratingDistribution.map((item) => ({ rating: item.ratingHalf / 2, count: item.count }))
    const rated = targets.reduce((sum, part) => sum + part.value, 0)
    // 별점 표는 반 별 10칸을 모두(없는 칸은 0). 막대 그림과 같은 칸 수
    const countByHalf = new Map(engagement.ratingDistribution.map((item) => [item.ratingHalf, item.count]))
    return (
        <ChartCard title="평가" meta={rated > 0 ? `이 기간 ${formatCount(rated)}개` : '이 기간'} table={rated > 0}>
            {rated === 0
                ? <p className="py-6 text-center text-sm text-mb-text-2">이 기간에 남긴 평가가 없습니다</p>
                : (
                    <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-1">
                        <div className="min-w-0">
                            <h4 className="text-sm text-mb-text-2">대상</h4>
                            <SegmentBar title="평가 대상" parts={targets} size="tall" noun="개" className="mt-2" />
                        </div>
                        <div className="min-w-0">
                            <h4 className="text-sm text-mb-text-2">별점</h4>
                            <RatingHistogram distribution={distribution} unit="건" className="mt-2" />
                            <ChartTable
                                caption="평가 별점 분포"
                                columns={['별점', '평가']}
                                rows={Array.from({ length: 10 }, (_, index) => index + 1).map((half) => ({
                                    key: half,
                                    cells: [`${half / 2}점`, `${formatCount(countByHalf.get(half) ?? 0)}건`],
                                }))}
                            />
                        </div>
                    </div>
                )}
        </ChartCard>
    )
}
