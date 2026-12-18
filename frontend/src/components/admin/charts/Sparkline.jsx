import { ACCENT_FILL, MUTED_FILL } from './vizColors'

const MIN_BAR = 3
// 끝점 반지름 4px + 바탕색 고리 2px가 칸 밖으로 나가지 않을 여백
const LINE_PAD = 6

const lastIndexOf = (values) => {
    for (let index = values.length - 1; index >= 0; index -= 1) {
        if (values[index] != null) return index
    }
    return -1
}

function Bars({ values, height, last }) {
    const max = values.reduce((best, value) => Math.max(best, value ?? 0), 0)
    return (
        <span className="flex items-end gap-0.5" style={{ height }}>
            {values.map((value, index) => {
                const current = index === last
                let bar = null
                if (value === 0) {
                    bar = <span className="block h-0.5 w-full max-w-1.5" style={{ background: current ? ACCENT_FILL : MUTED_FILL }} />
                } else if (value != null) {
                    const barHeight = Math.max((value / max) * height, MIN_BAR)
                    bar = (
                        <span
                            className="block w-full max-w-1.5 rounded-t-sm"
                            style={{ height: barHeight, background: current ? ACCENT_FILL : MUTED_FILL }}
                        />
                    )
                }
                return (
                    <span key={index} data-current={current || undefined} className="flex h-full min-w-0 flex-1 items-end justify-center">
                        {bar}
                    </span>
                )
            })}
        </span>
    )
}

// 선은 가로로 늘여 폭을 채우되 굵기는 그대로(non-scaling-stroke). 끝점은 늘어나지 않도록 SVG 밖 원으로
function Line({ values, height, last }) {
    const recorded = values.filter((value) => value != null)
    const min = Math.min(...recorded)
    const max = Math.max(...recorded)
    const span = max - min
    const count = values.length
    const xAt = (index) => (count === 1 ? 50 : (index / (count - 1)) * 100)
    const yAt = (value) => (span === 0 ? height / 2 : LINE_PAD + (1 - (value - min) / span) * (height - LINE_PAD * 2))

    let path = ''
    let pen = false
    values.forEach((value, index) => {
        if (value == null) {
            pen = false
            return
        }
        path += `${pen ? 'L' : 'M'}${xAt(index)},${yAt(value)}`
        pen = true
    })

    return (
        <span className="block pr-1.5" style={{ height }}>
            <span className="relative block h-full">
                <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="block h-full w-full overflow-visible">
                    <path d={path} fill="none" stroke={MUTED_FILL} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
                <span
                    data-current="true"
                    className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[var(--mb-fill)]"
                    style={{ left: `${xAt(last)}%`, top: yAt(values[last]), background: ACCENT_FILL }}
                />
            </span>
        </span>
    )
}

// 방향만 보이는 작은 추이. 축·눈금 없음, 마지막 칸만 강조색, 그 전은 청회색.
// 하루 0~3건이 대부분이라 기본은 막대(선은 없는 흐름을 그려 냄). 선은 값이 이어지는 지표(걸린 시간·평균 평점)에만.
// values: 숫자 또는 null(기록 전, 빈칸). label이 있으면 그림 하나로 읽히고 없으면 장식으로 숨김
export default function Sparkline({ values, variant = 'bar', height = 28, label, className = '' }) {
    const last = lastIndexOf(values)
    if (last < 0) return null

    const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }
    return (
        <span {...a11y} className={`block ${className}`}>
            {variant === 'line'
                ? <Line values={values} height={height} last={last} />
                : <Bars values={values} height={height} last={last} />}
        </span>
    )
}
