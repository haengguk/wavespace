// 곡 길이 251738 → '4:12'. 길이를 모르면 빈 문자열
export function formatTrackTime(ms) {
    if (!ms) return ''
    const total = Math.round(ms / 1000)
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
