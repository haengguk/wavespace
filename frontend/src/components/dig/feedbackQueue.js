import { useSyncExternalStore } from 'react'
import { SESSION_CLEARED_EVENT } from '../../utils/authChannel'

const RETRY_DELAY_MS = 500

// 카드 판단(담기·넘기기·평가)과 되돌리기를 누른 순서대로 하나씩 보내는 대기열.
// 화면을 떠나도 남은 요청을 보내고, 새로 연 화면이 그 끝을 기다릴 수 있도록 컴포넌트 밖에 둠
let waiting = []
let sending = null
const listeners = new Set()

const emit = () => [...listeners].forEach((listener) => listener())
const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
}
const isPending = () => sending !== null

// 응답이 없거나(연결 끊김·시간 초과) 서버 오류일 때만 잠시 뒤 한 번 더. 4xx는 다시 보내도 같은 결과
const canRetry = (error) => !error.response || error.response.status >= 500

const send = (job) => job.send().catch((error) => {
    if (!canRetry(error)) throw error
    return new Promise((resolve) => { setTimeout(resolve, RETRY_DELAY_MS) })
        .then(() => (sending === job ? job.send() : undefined))
})

const sendNext = () => {
    const job = waiting.shift() ?? null
    sending = job
    emit()
    if (!job) return
    const finish = (error) => {
        // 세션이 끝나 비워진 요청의 늦은 결과는 무시
        if (sending !== job) return
        job.failed = Boolean(error)
        // 같은 곡의 뒤 요청이 남아 있으면 그 결과가 최종이라 알리지 않음
        if (error && !waiting.some((other) => other.songId === job.songId)) job.onFail?.(error)
        sendNext()
    }
    send(job).then(() => finish(null), finish)
}

// 대기열 맨 뒤에 넣음. 비어 있으면 바로 보냄. send는 요청을 보내고 Promise를 돌려주는 함수, onFail은 끝내 실패했을 때 한 번
export function queueFeedback({ songId, send: request, onFail }) {
    const job = { songId, send: request, onFail, failed: false }
    waiting.push(job)
    if (!sending) sendNext()
    return job
}

// 서버에 남은 것이 없으면(아직 보내지 않았거나 저장에 실패) 대기열에서 빼고 true. 보내는 중이거나 저장됐으면 false
export function withdrawFeedback(job) {
    if (job.failed) return true
    const index = waiting.indexOf(job)
    if (index < 0) return false
    waiting.splice(index, 1)
    return true
}

// 남은 저장이 없으면 바로, 있으면 다 보낸 뒤에 한 번 부름. 돌려주는 함수로 취소
export function afterFeedback(callback) {
    if (!isPending()) {
        callback()
        return () => {}
    }
    const unsubscribe = subscribe(() => {
        if (isPending()) return
        unsubscribe()
        callback()
    })
    return unsubscribe
}

export const useFeedbackPending = () => useSyncExternalStore(subscribe, isPending, () => false)

// 로그아웃 뒤 남은 판단이 다음에 로그인한 사람의 기록으로 가지 않도록 비움
export function clearFeedback() {
    waiting = []
    sending = null
    emit()
}

if (typeof window !== 'undefined') window.addEventListener(SESSION_CLEARED_EVENT, clearFeedback)
