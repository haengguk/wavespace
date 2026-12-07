const pad = (value) => String(value).padStart(2, '0')

// 2026.11.25 형식. 날짜가 없거나 잘못되면 빈 문자열이다.
export function formatDate(value) {
    if (!value) return ''
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return ''
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`
}

// 2026.11.25 14:30 형식
export function formatDateTime(value) {
    const day = formatDate(value)
    if (!day) return ''
    const date = new Date(value)
    return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}
