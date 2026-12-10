import { useCallback, useEffect, useState } from 'react'
import { MAIL_WAIT_KEY as KEY } from './mailWaitStorage'

export const RESEND_WAIT_SECONDS = 60
export const MAIL_RATE_LIMITED_TEXT = '요청이 많아 지금은 인증 메일을 보낼 수 없습니다.'

// 탭 단위 보관. 새로고침해도 대기가 풀리지 않도록 저장하고, 저장소를 못 쓰면 이번 화면에서만 유지
const readUntil = () => {
    try {
        return Number(sessionStorage.getItem(KEY)) || 0
    } catch {
        return 0
    }
}

// 이미 더 긴 대기(429의 Retry-After 등)가 걸려 있으면 짧은 값으로 덮어쓰지 않음
export function startMailWait(seconds = RESEND_WAIT_SECONDS) {
    const until = Math.max(readUntil(), Date.now() + seconds * 1000)
    try {
        sessionStorage.setItem(KEY, String(until))
    } catch {
        // 저장하지 못해도 반환값으로 이번 화면의 대기는 유지
    }
    return until
}

// 서버 Retry-After(초). 없거나 이상하면 0
export const retryAfterSeconds = (error) => {
    const seconds = Number(error?.response?.headers?.['retry-after'])
    return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 0
}

// 1분까지는 초, 그보다 길면(429의 Retry-After) 분 단위로 올림
export const waitText = (seconds) => (seconds > 60
    ? `${Math.ceil(seconds / 60)}분 뒤에 다시 보낼 수 있습니다.`
    : `${seconds}초 뒤에 다시 보낼 수 있습니다.`)

const secondsBetween = (from, to) => Math.max(0, Math.ceil((to - from) / 1000))

const waitFrom = (until) => {
    const now = Date.now()
    return { until, now, total: secondsBetween(now, until) }
}

// 인증 메일을 보낸 뒤 다시 보낼 수 있을 때까지 남은 초(remaining)와 대기를 시작·불러온 시점의 초(total).
// 남은 시간이 있을 때만 초 경계에 맞춰 갱신
export default function useVerificationMailWait() {
    const [wait, setWait] = useState(() => waitFrom(readUntil()))
    const { until } = wait

    useEffect(() => {
        if (until <= Date.now()) return undefined
        let timer = 0
        const tick = () => {
            const current = Date.now()
            setWait((prev) => ({ ...prev, now: current }))
            if (current < until) timer = window.setTimeout(tick, (until - current) % 1000 || 1000)
        }
        timer = window.setTimeout(tick, (until - Date.now()) % 1000 || 1000)
        return () => window.clearTimeout(timer)
    }, [until])

    const start = useCallback((seconds) => setWait(waitFrom(startMailWait(seconds))), [])

    return { remaining: secondsBetween(wait.now, until), total: wait.total, start }
}
