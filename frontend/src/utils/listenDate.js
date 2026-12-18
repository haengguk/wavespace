// 서버가 Asia/Seoul 기준으로 "오늘"을 판단하므로 브라우저 시간대와 무관하게 같은 기준을 씀
const SEOUL_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export const MIN_LISTEN_DATE = '1900-01-01'

// 2026-11-30 형식
export const todayIso = () => SEOUL_DATE.format(new Date())

// ISO 날짜 문자열은 Date로 해석하면 시간대에 따라 하루가 밀리므로 문자열 그대로 쪼갬
const split = (iso) => {
    const [year, month, day] = String(iso).split('-').map(Number)
    return { year, month, day }
}

// 2026.11.30
export function formatListenDate(iso) {
    if (!iso) return ''
    const { year, month, day } = split(iso)
    return `${year}.${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}`
}

// 오늘 들음 · 어제 들음 · 11월 30일 들음 · 2025.11.30 들음(올해가 아닐 때)
export function listenDayLabel(iso) {
    if (!iso) return ''
    const today = todayIso()
    if (iso === today) return '오늘 들음'
    const now = split(today)
    const yesterday = new Date(Date.UTC(now.year, now.month - 1, now.day - 1)).toISOString().slice(0, 10)
    if (iso === yesterday) return '어제 들음'
    const { year, month, day } = split(iso)
    return year === now.year ? `${month}월 ${day}일 들음` : `${formatListenDate(iso)} 들음`
}

// 2026년 11월
export function listenMonthLabel(iso) {
    const { year, month } = split(iso)
    return `${year}년 ${month}월`
}

// { day: '30', weekday: '월' }
export function listenDayParts(iso) {
    const { year, month, day } = split(iso)
    return { day: String(day), weekday: WEEKDAYS[new Date(year, month - 1, day).getDay()] }
}

// 오류 문구, 올바르면 빈 문자열
export function validateListenDate(iso) {
    if (!iso) return '들은 날을 선택해 주세요.'
    if (iso < MIN_LISTEN_DATE) return '1900년 이후 날짜만 기록할 수 있습니다.'
    if (iso > todayIso()) return '오늘 이후 날짜는 기록할 수 없습니다.'
    return ''
}
