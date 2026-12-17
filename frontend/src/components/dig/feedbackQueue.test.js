import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SESSION_CLEARED_EVENT } from '../../utils/authChannel'
import { afterFeedback, clearFeedback, queueFeedback, withdrawFeedback } from './feedbackQueue'

const flush = () => vi.advanceTimersByTimeAsync(0)
const httpError = (status) => Object.assign(new Error(String(status)), { response: { status } })

// 응답을 손에 쥐고 성공·실패 시점을 정하는 요청
const request = (songId) => {
    const calls = []
    const send = vi.fn(() => new Promise((resolve, reject) => { calls.push({ resolve, reject }) }))
    const onFail = vi.fn()
    return {
        send,
        onFail,
        add: () => queueFeedback({ songId, send, onFail }),
        succeed: async () => { calls.at(-1).resolve(); await flush() },
        fail: async (error = new Error('network')) => { calls.at(-1).reject(error); await flush() },
    }
}

describe('feedbackQueue', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        clearFeedback()
    })

    it('비어 있으면 바로 보내고, 앞 요청이 끝난 뒤에 다음 것을 누른 순서대로 보냄', async () => {
        const [first, second, third] = [request(1), request(2), request(3)]
        ;[first, second, third].forEach((item) => item.add())

        expect(first.send).toHaveBeenCalledOnce()
        expect(second.send).not.toHaveBeenCalled()

        await first.succeed()
        expect(second.send).toHaveBeenCalledOnce()
        expect(third.send).not.toHaveBeenCalled()

        await second.succeed()
        expect(third.send).toHaveBeenCalledOnce()
    })

    it('연결 오류와 5xx는 잠시 뒤 한 번 더 보내고, 그래도 실패하면 알린 뒤 다음 요청으로 넘어감', async () => {
        const [first, second] = [request(1), request(2)]
        first.add()
        second.add()

        await first.fail()
        expect(first.onFail).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(500)
        expect(first.send).toHaveBeenCalledTimes(2)
        expect(second.send).not.toHaveBeenCalled()

        await first.fail(httpError(503))
        expect(first.send).toHaveBeenCalledTimes(2)
        expect(first.onFail).toHaveBeenCalledOnce()
        expect(second.send).toHaveBeenCalledOnce()
    })

    it('두 번째에 성공하면 실패로 보지 않음', async () => {
        const item = request(1)
        item.add()
        await item.fail(httpError(500))
        await vi.advanceTimersByTimeAsync(500)
        await item.succeed()
        expect(item.onFail).not.toHaveBeenCalled()
    })

    it('4xx는 다시 보내지 않고 바로 알림', async () => {
        const item = request(1)
        item.add()
        await item.fail(httpError(403))
        await vi.advanceTimersByTimeAsync(1000)
        expect(item.send).toHaveBeenCalledOnce()
        expect(item.onFail).toHaveBeenCalledOnce()
    })

    it('아직 보내지 않은 요청은 빼고, 보내는 중이거나 저장된 요청은 빼지 못하며, 실패한 요청은 뺀 것으로 봄', async () => {
        const [first, second, third] = [request(1), request(2), request(3)]
        const [firstJob, secondJob, thirdJob] = [first, second, third].map((item) => item.add())

        expect(withdrawFeedback(secondJob)).toBe(true)
        expect(withdrawFeedback(firstJob)).toBe(false)

        await first.succeed()
        expect(withdrawFeedback(firstJob)).toBe(false)
        expect(second.send).not.toHaveBeenCalled()

        await third.fail(httpError(400))
        expect(withdrawFeedback(thirdJob)).toBe(true)
    })

    it('같은 곡의 뒤 요청이 남아 있으면 앞 요청의 실패를 알리지 않음', async () => {
        const [save, other, undo] = [request(1), request(2), request(1)]
        ;[save, other, undo].forEach((item) => item.add())

        await save.fail(httpError(400))
        expect(save.onFail).not.toHaveBeenCalled()

        await other.fail(httpError(400))
        expect(other.onFail).toHaveBeenCalledOnce()
    })

    it('afterFeedback은 비어 있으면 바로, 아니면 다 보낸 뒤 한 번 부르고, 취소하면 부르지 않음', async () => {
        const now = vi.fn()
        afterFeedback(now)
        expect(now).toHaveBeenCalledOnce()

        const [first, second] = [request(1), request(2)]
        first.add()
        second.add()
        const later = vi.fn()
        const cancelled = vi.fn()
        afterFeedback(later)
        afterFeedback(cancelled)()

        await first.succeed()
        expect(later).not.toHaveBeenCalled()
        await second.succeed()
        expect(later).toHaveBeenCalledOnce()
        expect(cancelled).not.toHaveBeenCalled()
    })

    it('로그아웃하면 남은 요청과 다시 보내기를 버려 다음 사람의 기록으로 가지 않음', async () => {
        const [first, second] = [request(1), request(2)]
        first.add()
        second.add()
        await first.fail()

        window.dispatchEvent(new Event(SESSION_CLEARED_EVENT))
        await vi.advanceTimersByTimeAsync(1000)

        expect(first.send).toHaveBeenCalledOnce()
        expect(first.onFail).not.toHaveBeenCalled()
        expect(second.send).not.toHaveBeenCalled()

        const next = request(3)
        next.add()
        expect(next.send).toHaveBeenCalledOnce()
    })
})
