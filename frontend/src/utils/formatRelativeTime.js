import { formatDate } from './formatDate'

const MINUTE_MS = 60_000

// 방금 전·n분 전·n시간 전·n일 전, 일주일 이후는 날짜. 잘못된 값은 빈 문자열
// 기기 시계가 서버보다 느려 미래로 보이는 값은 방금 전으로 처리
export function formatRelativeTime(value, now) {
    const time = new Date(value).getTime()
    if (Number.isNaN(time)) return ''
    const minutes = Math.floor((now - time) / MINUTE_MS)
    if (minutes < 1) return '방금 전'
    if (minutes < 60) return `${minutes}분 전`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return `${hours}시간 전`
    const days = Math.floor(hours / 24)
    if (days < 7) return `${days}일 전`
    return formatDate(value)
}
