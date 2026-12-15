import { PERCENT_FROM } from '../charts/chartFormat'
import { DIG_SEED_GROUP_LABELS, DIG_SOURCE_LABELS } from '../../../utils/adminStats'

const SOURCE_LIMIT = 5
// 담기에서 온 카드와 평가에서 온 카드를 비교하는 출처라, 판단이 적어도 늘 보임
const SPLIT_SOURCE = 'SIMILAR_ARTIST'
const GROUP_ORDER = Object.keys(DIG_SEED_GROUP_LABELS)

const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0)

const shareOf = (saved, total) => ({ count: saved, of: total, ratio: total >= PERCENT_FROM ? saved / total : null })

// 서버가 출발점(seedGroup)별로 나눠 보낸 줄을 출처 하나로 묶음. 많은 순은 묶은 뒤의 판단 수 기준
function groupBySource(rows) {
    const groups = new Map()
    rows.forEach((row) => groups.set(row.source, [...(groups.get(row.source) ?? []), row]))
    return [...groups].map(([source, parts]) => ({ source, parts, total: sum(parts, 'total') }))
        .sort((a, b) => b.total - a.total)
}

const groupRank = (part) => {
    const rank = GROUP_ORDER.indexOf(part.seedGroup)
    return rank < 0 ? GROUP_ORDER.length : rank
}

// key는 출처와 출발점을 합침. 출처만 쓰면 나뉜 줄끼리 겹침
const toItems = ({ source, parts }) => [...parts]
    .sort((a, b) => groupRank(a) - groupRank(b))
    .map((part) => ({
        key: part.seedGroup ? `${source}:${part.seedGroup}` : source,
        label: DIG_SOURCE_LABELS[source] ?? source,
        ...(part.seedGroup ? { detail: DIG_SEED_GROUP_LABELS[part.seedGroup] ?? part.seedGroup } : {}),
        ...shareOf(part.saved, part.total),
    }))

// 판단이 많은 출처 다섯 곳 + 나머지는 기타. 순서는 판단 수라 표본이 작은 출처가 비율만으로 위에 오지 않음.
// 비슷한 아티스트는 나뉜 줄을 합쳐 한 곳으로 세고, 다섯 곳 밖이면 다섯째를 밀어내지 않고 여섯째로 더함
export function sourceItems(sources) {
    const ranked = groupBySource(sources.filter((row) => row.total > 0))
    const shown = ranked.filter((group, index) => index < SOURCE_LIMIT || group.source === SPLIT_SOURCE)
    const rest = ranked.filter((group) => !shown.includes(group)).flatMap((group) => group.parts)
    const items = shown.flatMap(toItems)
    if (rest.length === 0) return items
    return [...items, { key: 'OTHER', label: '기타', ...shareOf(sum(rest, 'saved'), sum(rest, 'total')) }]
}
