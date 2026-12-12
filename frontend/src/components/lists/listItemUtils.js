export const TYPE_LABEL = { SONG: '곡', ALBUM: '앨범', ARTIST: '아티스트' }

// 아티스트는 이름이 title이고 같은 이름의 다른 아티스트와 섞이지 않도록 ID를 함께 넘김
export const itemPath = (item) => {
    if (item.type === 'ARTIST') return `/artists/${encodeURIComponent(item.title)}?id=${item.itunesId}`
    return item.type === 'ALBUM' ? `/albums/${item.itunesId}` : `/songs/${item.itunesId}`
}
export const itemKey = (item) => `${item.type}:${item.itunesId}`

// 곡은 그 곡, 앨범은 첫 재생 가능 곡, 아티스트는 인기 곡 1위(리뷰 카드 미리듣기와 같은 규칙)
export const previewTargetOfItem = (item) => {
    if (!item?.itunesId) return null
    if (item.type === 'ALBUM') return { key: `ALBUM:${item.itunesId}`, url: `/api/music/previews/albums/${item.itunesId}` }
    if (item.type === 'ARTIST') {
        const params = new URLSearchParams({ name: item.title, id: item.itunesId })
        return { key: `ARTIST:${item.title}|${item.itunesId}`, url: `/api/music/previews/artists?${params}` }
    }
    return { key: `SONG:${item.itunesId}`, url: `/api/music/previews/songs/${item.itunesId}` }
}
// 보조 줄은 앱 전체와 같이 '아티스트 · 종류'. 아티스트 항목은 이름이 제목이라 종류만
export const itemSub = (item) => [item.artist, TYPE_LABEL[item.type]].filter(Boolean).join(' · ')

export const ITEM_SORTS = [
    { key: 'order', label: '리스트 순서' },
    { key: 'reverse', label: '역순' },
    { key: 'rating-desc', label: '평점 높은 순' },
    { key: 'rating-asc', label: '평점 낮은 순' },
    { key: 'title', label: '제목순' },
    { key: 'release-desc', label: '발매 최신순' },
    { key: 'release-asc', label: '발매 오래된 순' },
    { key: 'added-desc', label: '최근 담은 순' },
    { key: 'added-asc', label: '먼저 담은 순' },
]

export const ITEM_TYPES = [
    { key: 'all', label: '전체' },
    { key: 'ALBUM', label: '앨범' },
    { key: 'SONG', label: '곡' },
    { key: 'ARTIST', label: '아티스트' },
]

// 값이 없는 항목(평가 없음, 발매 연도 모름)은 오름·내림 어느 쪽이든 맨 뒤
const nullsLast = (get, direction) => (a, b) => {
    const left = get(a)
    const right = get(b)
    if (left == null && right == null) return 0
    if (left == null) return 1
    if (right == null) return -1
    return direction * (left - right)
}
const ratingOf = (item) => (item.reviewCount > 0 ? item.averageRating : null)
const addedOf = (item) => (item.addedAt ? Date.parse(item.addedAt) : null)

const COMPARE = {
    order: (a, b) => a.position - b.position,
    reverse: (a, b) => b.position - a.position,
    'rating-desc': nullsLast(ratingOf, -1),
    'rating-asc': nullsLast(ratingOf, 1),
    title: (a, b) => a.title.localeCompare(b.title, 'ko'),
    'release-desc': nullsLast((item) => item.releaseYear, -1),
    'release-asc': nullsLast((item) => item.releaseYear, 1),
    'added-desc': nullsLast(addedOf, -1),
    'added-asc': nullsLast(addedOf, 1),
}

// year: 'all' | '1990s'(연대) | '1997'(연도)
const matchesYear = (releaseYear, year) => {
    if (year === 'all') return true
    if (!releaseYear) return false
    if (year.endsWith('s')) return Math.floor(releaseYear / 10) * 10 === Number(year.slice(0, -1))
    return releaseYear === Number(year)
}

// 화면에서 고른 정렬·필터를 적용. 같은 값끼리는 리스트 순서를 유지
export function arrangeItems(items, { sort, type, genre, year }) {
    const compare = COMPARE[sort] || COMPARE.order
    return items
        .filter((item) => (type === 'all' || item.type === type)
            && (genre === 'all' || item.genre === genre)
            && matchesYear(item.releaseYear, year))
        .sort((a, b) => compare(a, b) || a.position - b.position)
}

// 이 리스트에 실제로 있는 장르만 많은 순으로 정렬
export function genreOptions(items) {
    const counts = new Map()
    items.forEach((item) => {
        if (item.genre) counts.set(item.genre, (counts.get(item.genre) || 0) + 1)
    })
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
        .map(([genre]) => genre)
}

// 이 리스트에 있는 연대와 그 안의 연도, 최근 순
export function yearOptions(items) {
    const decades = new Map()
    items.forEach((item) => {
        if (!item.releaseYear) return
        const decade = Math.floor(item.releaseYear / 10) * 10
        if (!decades.has(decade)) decades.set(decade, new Set())
        decades.get(decade).add(item.releaseYear)
    })
    return [...decades.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([decade, years]) => ({ decade, years: [...years].sort((a, b) => b - a) }))
}
