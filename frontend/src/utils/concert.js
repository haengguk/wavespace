// 서버 ID 검증(^PF\d{1,14}$)과 같은 규칙. 어긋나는 주소는 API를 부르지 않고 404
export const KOPIS_ID_PATTERN = /^PF\d{1,14}$/
// setlist.fm 세트리스트 ID(서버 검증과 같은 규칙)
export const SETLIST_ID_PATTERN = /^[0-9a-f]{6,12}$/

export const KOPIS_URL = 'https://www.kopis.or.kr'
export const KOPIS_ATTRIBUTION = '출처: (재)예술경영지원센터 공연예술통합전산망(www.kopis.or.kr)'

export const STATUS_TABS = [
    { key: 'upcoming', label: '다가오는 공연', api: 'UPCOMING' },
    { key: 'ongoing', label: '공연 중', api: 'ONGOING' },
    { key: 'past', label: '지난 공연', api: 'PAST' },
]

export const STATUS_LABELS = {
    UPCOMING: '공연 예정',
    ONGOING: '공연 중',
    PAST: '공연 종료',
}

// 값 ''은 조건 없음
export const PERIOD_OPTIONS = [
    { value: '', label: '전체' },
    { value: 'week', label: '이번 주' },
    { value: 'month', label: '이번 달' },
]

// KOPIS가 주는 시도명 그대로가 필터 값. 화면에는 짧은 이름
// 광주·전남은 2026년 통합 뒤 '전남광주통합특별시' 하나로만 옴(2026-12-02 동기화 실측)
export const AREAS = [
    ['서울특별시', '서울'],
    ['경기도', '경기'],
    ['인천광역시', '인천'],
    ['부산광역시', '부산'],
    ['대구광역시', '대구'],
    ['전남광주통합특별시', '광주·전남'],
    ['대전광역시', '대전'],
    ['울산광역시', '울산'],
    ['세종특별자치시', '세종'],
    ['강원특별자치도', '강원'],
    ['충청북도', '충북'],
    ['충청남도', '충남'],
    ['전북특별자치도', '전북'],
    ['경상북도', '경북'],
    ['경상남도', '경남'],
    ['제주특별자치도', '제주'],
    ['해외', '해외'],
]
const AREA_SHORT = new Map(AREAS)

export const areaLabel = (area) => AREA_SHORT.get(area) ?? area

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const NBSP = String.fromCharCode(0xa0)
const pad = (value) => String(value).padStart(2, '0')

// 'yyyy-MM-dd'를 현지 날짜로. Date 생성자에 문자열을 그대로 주면 UTC 자정으로 읽혀 하루 밀림
export function parseLocalDate(value) {
    if (!value) return null
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year, month - 1, day)
}

export const toIsoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

function formatDay(date, withYear) {
    const head = withYear ? `${date.getFullYear()}.` : ''
    // 요일만 다음 줄로 떨어지지 않도록 줄바꿈 없는 공백
    return `${head}${date.getMonth() + 1}.${date.getDate()}${NBSP}(${WEEKDAYS[date.getDay()]})`
}

// 같은 해면 끝 날짜의 연도는 생략. full이면 올해 공연에도 연도를 붙임
export function formatConcertPeriod(startValue, endValue, { full = false, openRun = false } = {}) {
    const start = parseLocalDate(startValue)
    const end = parseLocalDate(endValue)
    if (!start) return ''
    const thisYear = new Date().getFullYear()
    const startWithYear = full || start.getFullYear() !== thisYear || (end && end.getFullYear() !== start.getFullYear())
    const first = formatDay(start, startWithYear)
    if (openRun) return `${first} ~ 오픈런`
    if (!end || end.getTime() === start.getTime()) return first
    return `${first} ~ ${formatDay(end, end.getFullYear() !== start.getFullYear())}`
}

// 이번 주는 월요일부터 일요일까지, 이번 달은 1일부터 말일까지. 서버는 공연 기간이 겹치면 포함
export function periodRange(period, today = new Date()) {
    if (period === 'week') {
        const offset = (today.getDay() + 6) % 7
        const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
        const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
        return { from: toIsoDate(monday), to: toIsoDate(sunday) }
    }
    if (period === 'month') {
        return {
            from: toIsoDate(new Date(today.getFullYear(), today.getMonth(), 1)),
            to: toIsoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)),
        }
    }
    return null
}

// 날짜 뒤에 붙이는 공연 종류. 제목에 이미 있는 말은 되풀이하지 않음
export const concertLabels = (concert) => [concert.foreignTour && '내한', concert.festival && '페스티벌']
    .filter((label) => label && !concert.title.includes(label))

export const naverMapUrl = (query) => `https://map.naver.com/p/search/${encodeURIComponent(query)}`

export const artistPath = (artist) => `/artists/${encodeURIComponent(artist.name)}${artist.itunesArtistId ? `?id=${artist.itunesArtistId}` : ''}`
