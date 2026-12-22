import { PERCENT_FROM } from '../charts/chartFormat'
import { DIG_SEED_GROUP_LABELS, DIG_SOURCE_LABELS, formatCount } from '../../../utils/adminStats'

const SOURCE_LIMIT = 5
// 서로 견줘 디깅 설정을 조정하는 출처라, 판단이 적어도 기타로 합치지 않음
const COMPARED_SOURCES = ['SIMILAR_ARTIST', 'SIMILAR_OF_SIMILAR', 'SUBGENRE_ARTIST', 'GENRE_TOP', 'LABEL_MATE', 'GENRE_CATALOG']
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
        // 화면이 서버보다 먼저 배포되면 인원이 없음
        ...(part.users != null ? { note: `${formatCount(part.users)}명` } : {}),
    }))

// 판단이 많은 출처 다섯 곳과 견주는 출처 + 나머지는 기타. 순서는 판단 수라 표본이 작은 출처가 비율만으로 위에 오지 않음.
// 시드 종류로 나뉜 줄은 합쳐 한 곳으로 셈. 기타는 출처끼리 같은 사람이 겹쳐 인원을 적지 않음
export function sourceItems(sources) {
    const ranked = groupBySource(sources.filter((row) => row.total > 0))
    const shown = ranked.filter((group, index) => index < SOURCE_LIMIT || COMPARED_SOURCES.includes(group.source))
    const rest = ranked.filter((group) => !shown.includes(group)).flatMap((group) => group.parts)
    const items = shown.flatMap(toItems)
    if (rest.length === 0) return items
    return [...items, { key: 'OTHER', label: '기타', ...shareOf(sum(rest, 'saved'), sum(rest, 'total')) }]
}
