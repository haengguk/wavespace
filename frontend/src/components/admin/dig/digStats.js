import { PERCENT_FROM } from '../charts/chartFormat'
import { DIG_SOURCE_LABELS } from '../../../utils/adminStats'

const SOURCE_LIMIT = 5

// 판단이 많은 출처 다섯 곳 + 나머지는 기타. 순서는 판단 수라 표본이 작은 출처가 비율만으로 위에 오지 않음
export function sourceItems(sources) {
    const ratioOf = (count, of) => (of >= PERCENT_FROM ? count / of : null)
    const top = sources.slice(0, SOURCE_LIMIT).map((source) => ({
        key: source.source,
        label: DIG_SOURCE_LABELS[source.source] ?? source.source,
        count: source.saved,
        of: source.total,
        ratio: ratioOf(source.saved, source.total),
    }))
    const rest = sources.slice(SOURCE_LIMIT)
    if (rest.length === 0) return top
    const saved = rest.reduce((sum, source) => sum + source.saved, 0)
    const total = rest.reduce((sum, source) => sum + source.total, 0)
    return [...top, { key: 'OTHER', label: '기타', count: saved, of: total, ratio: ratioOf(saved, total) }]
}
