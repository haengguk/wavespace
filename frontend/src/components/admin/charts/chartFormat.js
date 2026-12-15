import { formatCount } from '../../../utils/adminStats'

// 분모(이전 값·합계)가 10 미만이면 백분율이 과장되므로 개수로(적은 표본 n/N 규칙과 같은 기준)
export const PERCENT_FROM = 10

export const percentText = (value, max) => `${Math.round((value / max) * 100)}%`

export const shareText = (value, total) => (total < PERCENT_FROM ? `${value}/${total}` : percentText(value, total))

// 이전 기간 대비 변화. 같으면 direction 0
// format: 값 표기(평균처럼 소수가 있는 값은 소수 한 자리 등). 표기상 같은 두 값은 같음으로 봄
export function describeChange({ value, previous, unit = '', format = formatCount }) {
    if (value == null || previous == null) return null
    const diff = value - previous
    if (diff === 0 || format(value) === format(previous)) return { direction: 0, amount: '같음', spoken: '같음' }
    const direction = diff > 0 ? 1 : -1
    let amount
    if (previous >= PERCENT_FROM) {
        const percent = (Math.abs(diff) / previous) * 100
        amount = percent < 1 ? '1% 미만' : `${Math.round(percent)}%`
    } else {
        amount = `${format(Math.abs(diff))}${unit}`
    }
    return { direction, amount, spoken: `${amount} ${direction > 0 ? '늘어남' : '줄어듦'}` }
}

// 한도 대비 상태. 한도 근접은 warn, 넘음은 danger. 목표(위가 좋은 지표)의 상태는 호출하는 쪽이 문구와 함께 정함
export function limitStatus(value, max, { warnAt = 0.8 } = {}) {
    if (max <= 0) return 'ok'
    const ratio = value / max
    if (ratio >= 1) return 'danger'
    if (ratio >= warnAt) return 'warn'
    return 'ok'
}

// 깔때기에서 직전 단계 대비 가장 많이 빠진 단계(앞 단계가 0이면 비교 안 함). 빠진 사람이 없으면 null
export function biggestDrop(steps) {
    let found = null
    steps.forEach((step, index) => {
        if (index === 0) return
        const of = step.of ?? steps[index - 1].value
        if (of <= 0 || step.value >= of) return
        const kept = step.value / of
        if (!found || kept < found.kept) found = { ...step, of, kept }
    })
    return found
}

// 도넛 조각마다 그릴 각도. 최소 각도로 올린 작은 조각만큼 큰 조각들에서 비례로 덜어 틈까지 더한 합이 한 바퀴(조각끼리 겹치지 않음)
export function sweepsOf(values, total, gap, minAngle) {
    const full = Math.PI * 2 - gap * values.length
    const small = (value) => (value / total) * full < minAngle
    const smallCount = values.filter(small).length
    const bigTotal = values.reduce((sum, value) => (small(value) ? sum : sum + value), 0)
    const bigRoom = full - smallCount * minAngle
    return values.map((value) => (small(value) ? minAngle : (value / bigTotal) * bigRoom))
}
