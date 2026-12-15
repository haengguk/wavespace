import { SIGNUP_METHOD_LABELS, formatMonthDay } from '../../utils/adminStats'
import { isIndefinite } from './reportLabels'

export const USER_STATUS_OPTIONS = [
    { key: 'ALL', label: '전체' },
    { key: 'ACTIVE', label: '활동' },
    { key: 'SUSPENDED', label: '정지' },
    { key: 'WITHDRAWN', label: '탈퇴' },
    { key: 'ADMIN', label: '관리자' },
]

export const USER_SORT_OPTIONS = [
    { value: 'RECENT', label: '최근 가입순' },
    { value: 'LAST_VISIT', label: '최근 방문순' },
    { value: 'REVIEWS', label: '평가 많은 순' },
    { value: 'REPORTS', label: '받은 신고 많은 순' },
]

export const PROVIDER_LABELS = { GOOGLE: '구글', NAVER: '네이버', KAKAO: '카카오' }

export const signupMethodLabel = (method) => SIGNUP_METHOD_LABELS[method] ?? method

// 가입 경로 문장. 네 이름(이메일·구글·네이버·카카오) 모두 받침이 없거나 ㄹ이라 '로'
export const signupSentence = (method) => `${signupMethodLabel(method)}로 가입`

const pad = (value) => String(value).padStart(2, '0')

// 날짜만 쓰는 LocalDate·LocalDateTime 문자열을 시간대 변환 없이 숫자로
const ymd = (value) => String(value).slice(0, 10).split('-').map(Number)

// 올해면 "11.30", 아니면 "2025.11.30"
export const formatShortDate = (value, thisYear) => {
    if (!value) return ''
    const [year, month, day] = ymd(value)
    return year === thisYear ? `${month}.${pad(day)}` : `${year}.${pad(month)}.${pad(day)}`
}

export const formatFullDate = (value) => {
    if (!value) return ''
    const [year, month, day] = ymd(value)
    return `${year}.${pad(month)}.${pad(day)}`
}

const dayNumber = (value) => {
    const [year, month, day] = ymd(value)
    return Date.UTC(year, month - 1, day) / 86_400_000
}

// 기기 시각 기준 오늘(YYYY-MM-DD). 방문 날짜와 같은 달력으로 비교
export const localToday = () => {
    const now = new Date()
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export const daysBetween = (from, to) => dayNumber(to) - dayNumber(from)

// 목록 행의 최근 방문 막대 값. 방문한 날 1, 안 온 날 0, 서비스 방문 기록이 시작되기 전은 null(빈칸)
export const visitSeries = (window, recentVisits) => {
    const visited = new Set(recentVisits)
    return Array.from({ length: daysBetween(window.from, window.to) + 1 }, (_, index) => {
        const day = addDays(window.from, index)
        if (!window.since || day < window.since) return null
        return visited.has(day) ? 1 : 0
    })
}

export const addDays = (value, days) => {
    const date = new Date((dayNumber(value) + days) * 86_400_000)
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

// 최근 방문: 오늘·어제·n일 전(7일 미만), 그보다 오래면 날짜
export const formatVisitDay = (value, today) => {
    if (!value) return '기록 없음'
    const diff = daysBetween(value, today)
    if (diff <= 0) return '오늘'
    if (diff === 1) return '어제'
    if (diff < 7) return `${diff}일 전`
    return formatShortDate(value, Number(today.slice(0, 4)))
}

// 정지 기한 문구. 무기한이면 기한 없이
export const suspensionUntilText = (until) => {
    if (!until) return ''
    return isIndefinite(until) ? '무기한' : `${formatMonthDay(until)}까지`
}
