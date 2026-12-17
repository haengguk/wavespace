// 관리자 차트 전용 색. 색은 항목을 따라가야 하므로 호출하는 쪽이 항목마다 고정 번호를 줌(순위로 칠하지 않음)
const CATEGORY = [
    { fill: 'var(--mb-viz-1)', ink: 'var(--mb-accent-ink)' },
    { fill: 'var(--mb-viz-2)', ink: 'var(--mb-ink)' },
    { fill: 'var(--mb-viz-3)', ink: 'var(--mb-ink)' },
    { fill: 'var(--mb-viz-4)', ink: 'var(--mb-ink)' },
    { fill: 'var(--mb-viz-5)', ink: 'var(--mb-ink)' },
]

export const CATEGORY_LIMIT = CATEGORY.length

export const categoryTone = (index) => {
    if (index < 0 || index >= CATEGORY.length) {
        throw new RangeError(`범주 색은 ${CATEGORY.length}개까지입니다. 나머지는 '기타'로 접어야 합니다`)
    }
    return CATEGORY[index]
}

// "어떤 상태인지"가 주제인 조각. 초록·호박 위 글자는 검정이 대비가 큼(5:1 이상)
export const OK_TONE = { fill: 'var(--mb-viz-ok)', ink: 'var(--mb-ink)' }
export const WARN_TONE = { fill: 'var(--mb-viz-warn)', ink: 'var(--mb-ink)' }

export const MUTED_FILL = 'var(--mb-viz-muted)'
// 범주 중 "없음·기타"처럼 값이 아닌 나머지. 범주 색과 섞이지 않는 회색
export const MUTED_TONE = { fill: MUTED_FILL, ink: 'var(--mb-ink)' }
export const ACCENT_FILL = 'var(--mb-accent)'
// 농도 칸(히트맵·재방문 표)의 안쪽 얇은 경계. 0건·옅은 칸이 흰 카드에 묻히지 않게 하고 진한 칸에서는 드러나지 않음
export const CELL_EDGE = 'ring-1 ring-inset ring-slate-900/[0.08]'
