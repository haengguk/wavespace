import { formatCount, formatMonthDay } from '../../../utils/adminStats'

export const BAR_RADIUS = 4
export const MAX_BAR_WIDTH = 24

export const bucketLabel = (date, unit) => (unit === 'WEEK' ? `${formatMonthDay(date)} 주` : formatMonthDay(date))

export const bucketNoun = (unit) => (unit === 'WEEK' ? '주' : '날')

// 칸 폭의 72%, 24px 상한. 남는 폭은 막대 사이 여백
export const barWidthFor = (slot) => Math.max(2, Math.min(slot * 0.72, MAX_BAR_WIDTH))

// 위 모서리만 둥근 막대. 반지름보다 낮은 막대는 사각형에 가깝게
export const barPath = (x, y, width, height) => {
    const r = Math.min(BAR_RADIUS, width / 2, height / 2)
    const bottom = y + height
    return `M${x},${bottom}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${bottom}Z`
}

// 기록 전(null) 칸은 빼고 합계·최댓값·평균
export function seriesStats(points) {
    const recorded = points.filter((point) => point.value != null)
    const max = recorded.reduce((best, point) => Math.max(best, point.value), 0)
    const total = recorded.reduce((sum, point) => sum + point.value, 0)
    const average = recorded.length ? Math.round((total / recorded.length) * 10) / 10 : 0
    const peak = recorded.find((point) => point.value === max) ?? null
    return { max, total, average, peak }
}

// 카드 머리 오른쪽 값. 방문처럼 날마다 다른 사람을 세는 지표는 합계가 의미 없어 평균
export function seriesAmount({ points, unit = 'DAY', noun = '', aggregate = 'sum' }) {
    const { total, average } = seriesStats(points)
    if (aggregate === 'average') return `${unit === 'WEEK' ? '주' : '하루'} 평균 ${average}${noun}`
    return `${formatCount(total)}${noun}`
}
