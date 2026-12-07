// 발매일은 서버가 한국 날짜 그대로 'YYYY-MM-DD'로 보냄. 브라우저 시간대에 따라 하루가 밀리지 않도록 숫자로만 다룸
const DAY_MS = 24 * 60 * 60 * 1000

function parseDay(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '')
    if (!match) return null
    return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
}

const toUtc = ({ year, month, day }) => Date.UTC(year, month - 1, day)

// 2026-11-27 → 11월 27일
export function formatReleaseDay(value) {
    const day = parseDay(value)
    return day ? `${day.month}월 ${day.day}일` : ''
}

// 2026-11-27 → 2026년 11월 27일
export function formatReleaseDate(value) {
    const day = parseDay(value)
    return day ? `${day.year}년 ${day.month}월 ${day.day}일` : ''
}

export function releaseYear(value) {
    return parseDay(value)?.year ?? null
}

const RECORD_TYPE_LABELS = { ALBUM: '앨범', EP: 'EP', SINGLE: '싱글' }

export const recordTypeLabel = (recordType) => RECORD_TYPE_LABELS[recordType] ?? null

// iTunes는 싱글·EP를 이름 끝에 붙여 보냄. 형태는 따로 보여 주므로 제목에서는 뺌
const RELEASE_SUFFIXES = [
    { suffix: ' - Single', kind: '싱글' },
    { suffix: ' - EP', kind: 'EP' },
]

// 형태 필드가 없는 응답(아티스트의 다른 앨범 등)은 이름 끝으로 형태를 구분. 끝 표시가 없으면 정규 앨범
export function splitReleaseName(name = '') {
    const match = RELEASE_SUFFIXES.find(({ suffix }) => name.endsWith(suffix))
    return match ? { title: name.slice(0, -match.suffix.length), kind: match.kind } : { title: name, kind: '앨범' }
}

export const releaseTitle = (name = '') => splitReleaseName(name).title

// 월요일 시작 달력 주 기준으로 today와 몇 주 떨어졌는지. 0이면 이번 주
export function weeksBefore(value, today) {
    const day = parseDay(value)
    const base = parseDay(today)
    if (!day || !base) return null
    const mondayOf = (time) => time - ((new Date(time).getUTCDay() + 6) % 7) * DAY_MS
    return Math.max(0, Math.round((mondayOf(toUtc(base)) - mondayOf(toUtc(day))) / (7 * DAY_MS)))
}

export function weekLabel(weeks) {
    if (weeks === 0) return '이번 주'
    if (weeks === 1) return '지난주'
    return `${weeks}주 전`
}
