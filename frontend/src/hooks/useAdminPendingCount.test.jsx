import { act, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchAdminSummary } from '../api/admin'
import { renderWithProviders } from '../test/render'
import { SESSION_CLEARED_EVENT } from '../utils/authChannel'
import useAdminPendingCount, { announceReportsChanged } from './useAdminPendingCount'

vi.mock('../api/admin', () => ({ fetchAdminSummary: vi.fn() }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }

function Badge({ label }) {
    return <p data-testid={label}>{useAdminPendingCount()}</p>
}

// 메뉴바와 관리 화면처럼 두 곳이 동시에 쓰는 상황
function TwoBadges() {
    const [showSecond, setShowSecond] = useState(true)
    return (
        <>
            <Badge label="nav" />
            {showSecond && <Badge label="admin" />}
            <button type="button" onClick={() => setShowSecond(false)}>관리 화면 닫기</button>
        </>
    )
}

const deferred = () => {
    let resolve
    const promise = new Promise((done) => { resolve = done })
    return { promise, resolve }
}

describe('useAdminPendingCount', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        fetchAdminSummary.mockResolvedValue({ pendingTargets: 3 })
    })

    afterEach(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    })

    it('두 곳에서 써도 마운트·주기·탭 복귀·변경 신호마다 요청은 한 번', async () => {
        renderWithProviders(<TwoBadges />, { user: ADMIN })
        await act(async () => {})

        expect(fetchAdminSummary).toHaveBeenCalledTimes(1)
        expect(screen.getByTestId('nav')).toHaveTextContent('3')
        expect(screen.getByTestId('admin')).toHaveTextContent('3')

        await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000) })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(2)

        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
        await act(async () => { await vi.advanceTimersByTimeAsync(10 * 60_000) })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(2)

        Object.defineProperty(document, 'hidden', { configurable: true, value: false })
        await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(3)

        await act(async () => { announceReportsChanged() })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(4)
    })

    it('한 곳이 사라져도 남은 곳의 주기 조회는 이어지고, 모두 사라지면 멈춤', async () => {
        const { unmount } = renderWithProviders(<TwoBadges />, { user: ADMIN })
        await act(async () => {})
        expect(fetchAdminSummary).toHaveBeenCalledTimes(1)

        fireEvent.click(screen.getByRole('button', { name: '관리 화면 닫기' }))
        expect(screen.queryByTestId('admin')).toBeNull()
        await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000) })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(2)
        expect(screen.getByTestId('nav')).toHaveTextContent('3')

        unmount()
        await act(async () => { await vi.advanceTimersByTimeAsync(15 * 60_000) })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(2)
    })

    it('로그아웃 신호에 공용 값을 비우고 그 뒤 도착한 이전 응답은 버림', async () => {
        renderWithProviders(<TwoBadges />, { user: ADMIN })
        await act(async () => {})
        expect(screen.getByTestId('nav')).toHaveTextContent('3')

        const late = deferred()
        fetchAdminSummary.mockReturnValueOnce(late.promise)
        await act(async () => { announceReportsChanged() })
        await act(async () => { window.dispatchEvent(new Event(SESSION_CLEARED_EVENT)) })

        expect(screen.getByTestId('nav')).toHaveTextContent('0')
        expect(screen.getByTestId('admin')).toHaveTextContent('0')

        await act(async () => { late.resolve({ pendingTargets: 9 }) })
        expect(screen.getByTestId('nav')).toHaveTextContent('0')
    })

    it('관리자가 아니면 요청하지 않음', async () => {
        renderWithProviders(<TwoBadges />, { user: { id: 2, username: 'member', role: 'USER' } })
        await act(async () => {})

        expect(fetchAdminSummary).not.toHaveBeenCalled()
        expect(screen.getByTestId('nav')).toHaveTextContent('0')
    })

    it('401·403을 받으면 주기 조회를 멈춤', async () => {
        fetchAdminSummary.mockRejectedValue(Object.assign(new Error('403'), { response: { status: 403 } }))
        renderWithProviders(<TwoBadges />, { user: ADMIN })
        await act(async () => {})
        expect(fetchAdminSummary).toHaveBeenCalledTimes(1)

        await act(async () => { await vi.advanceTimersByTimeAsync(15 * 60_000) })
        expect(fetchAdminSummary).toHaveBeenCalledTimes(1)
    })
})
