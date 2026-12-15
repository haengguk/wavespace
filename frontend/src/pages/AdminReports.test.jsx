import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { subscribeReportsChanged } from '../hooks/useAdminPendingCount'
import { setReducedMotion } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import AdminReportsPage from './AdminReportsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }

const group = (targetId, { target, ...patch } = {}) => ({
    targetType: 'REVIEW',
    targetId,
    status: 'RECEIVED',
    reportCount: 2,
    reasons: { ABUSE: 2 },
    firstReportedAt: '2026-12-10T10:00:00',
    reports: [{ reason: 'ABUSE', details: '욕설이 있어요', createdAt: '2026-12-10T10:00:00', reporter: { id: 30, username: 'reporter' } }],
    handling: null,
    target: { title: null, preview: `본문 ${targetId}`, path: `/reviews/${targetId}`, deleted: false, author: { id: 20, username: `writer${targetId}`, suspendedUntil: null }, ...target },
    ...patch,
})

const renderReports = (items) => {
    // 요약 띠의 통계 요청은 이 테스트와 무관해 응답 없이 둠
    api.get.mockImplementation((url) => (url === '/api/admin/reports'
        ? Promise.resolve({ data: { items, totalElements: items.length, totalPages: 1 } })
        : new Promise(() => {})))
    return renderWithProviders(<AdminReportsPage />, { route: '/admin/reports', user: ADMIN })
}

const rowButton = (id) => screen.findByRole('button', { name: new RegExp(`writer${id}`) })

// 행을 펼치고 그 행의 처리 도구를 돌려줌
const openRow = async (events, button) => {
    await events.click(button)
    return within(within(button.closest('li')).getByRole('region', { name: '처리' }))
}

describe('AdminReportsPage 신고 처리', () => {
    beforeEach(() => {
        setReducedMotion(true)
        api.get.mockReset()
        api.post.mockReset()
    })

    it('기각은 확인을 거쳐 보내고, 처리한 행을 빼며 다음 행으로 초점을 옮기고 대기 수를 다시 세게 함', async () => {
        api.post.mockResolvedValue({ data: { handledReports: 2, authorSuspendedUntil: null } })
        const changed = vi.fn()
        const unsubscribe = subscribeReportsChanged(changed)
        const { events } = renderReports([group(1), group(2)])
        const panel = await openRow(events, await rowButton(1))

        await events.click(panel.getByRole('button', { name: '기각' }))
        const dialog = within(screen.getByRole('dialog', { name: '신고 2건을 기각하시겠습니까?' }))
        expect(dialog.getByRole('button', { name: '취소' })).toHaveFocus()
        expect(api.post).not.toHaveBeenCalled()
        await events.click(dialog.getByRole('button', { name: '기각' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/reports/actions', {
            targetType: 'REVIEW', targetId: 1, action: 'DISMISS', note: null, suspend: null,
        })
        expect(await screen.findByText('신고 2건을 기각했습니다.')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('button', { name: /writer1/ })).not.toBeInTheDocument())
        await waitFor(() => expect(screen.getByRole('button', { name: /writer2/ })).toHaveFocus())
        expect(changed).toHaveBeenCalledTimes(1)
        unsubscribe()
    })

    it('숨기면서 작성자를 정지하면 기간·사유·메모를 확인 창에 보이고 앞뒤 빈칸을 뺀 값을 보냄', async () => {
        api.post.mockResolvedValue({ data: { handledReports: 2, authorSuspendedUntil: '2027-01-14T10:00:00' } })
        const { events } = renderReports([group(1)])
        const panel = await openRow(events, await rowButton(1))

        await events.type(panel.getByLabelText(/처리 메모/), ' 재발 ')
        await events.click(panel.getByRole('radio', { name: '30일' }))
        await events.type(panel.getByLabelText(/정지 사유/), ' 욕설 반복 ')
        await events.click(panel.getByRole('button', { name: '숨기기' }))

        const dialog = screen.getByRole('dialog', { name: '이 리뷰를 숨기시겠습니까?' })
        expect(dialog).toHaveTextContent('writer1 · 30일')
        expect(dialog).toHaveTextContent('사유: 욕설 반복')
        expect(dialog).toHaveTextContent('메모 재발')
        await events.click(within(dialog).getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/reports/actions', {
            targetType: 'REVIEW', targetId: 1, action: 'HIDE', note: '재발', suspend: { days: 30, reason: '욕설 반복' },
        })
        expect(await screen.findByText('숨기고 신고 2건을 처리했습니다. 작성자를 정지했습니다.')).toBeInTheDocument()
        expect(await screen.findByText('처리할 신고가 없습니다')).toBeInTheDocument()
    })

    it('무기한 정지는 기간 없이 보냄', async () => {
        api.post.mockResolvedValue({ data: { handledReports: 2, authorSuspendedUntil: '9999-12-31T00:00:00' } })
        const { events } = renderReports([group(1)])
        const panel = await openRow(events, await rowButton(1))

        await events.click(panel.getByRole('radio', { name: '무기한' }))
        await events.type(panel.getByLabelText(/정지 사유/), '도배')
        await events.click(panel.getByRole('button', { name: '기각' }))
        await events.click(within(screen.getByRole('dialog')).getByRole('button', { name: '기각' }))

        expect(api.post.mock.calls[0][1].suspend).toEqual({ days: null, reason: '도배' })
    })

    it('정지를 골랐는데 사유가 비면 확인 창을 열지 않고 사유 칸으로 보냄', async () => {
        const { events } = renderReports([group(1)])
        const panel = await openRow(events, await rowButton(1))

        await events.click(panel.getByRole('radio', { name: '7일' }))
        await events.click(panel.getByRole('button', { name: '숨기기' }))

        expect(panel.getByText('정지 사유를 입력해 주세요.')).toBeInTheDocument()
        expect(panel.getByLabelText(/정지 사유/)).toHaveFocus()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('이미 삭제된 콘텐츠는 기각만, 작성자를 모르면 정지 없이 처리', async () => {
        const { events } = renderReports([group(1, { target: { deleted: true, author: null } })])
        const panel = await openRow(events, await screen.findByRole('button', { name: /알 수 없는 작성자/ }))

        expect(panel.getByRole('button', { name: '숨기기' })).toBeDisabled()
        expect(panel.getByRole('button', { name: '기각' })).toBeEnabled()
        expect(panel.getByRole('radio', { name: '7일' })).toBeDisabled()
        expect(panel.getByText('작성자를 찾을 수 없어 정지할 수 없습니다.')).toBeInTheDocument()
    })

    it.each([
        ['서버가 이유를 주면 그 문구', { response: { data: { message: '이미 처리된 신고입니다.' } } }, '이미 처리된 신고입니다.'],
        ['이유를 모르면 기본 문구', new Error('network'), '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
    ])('처리하지 못하면 확인 창과 행을 그대로 두고 알림: %s', async (_, failure, message) => {
        api.post.mockRejectedValue(failure)
        const { events } = renderReports([group(1)])
        const panel = await openRow(events, await rowButton(1))

        await events.click(panel.getByRole('button', { name: '기각' }))
        const dialog = within(screen.getByRole('dialog'))
        await events.click(dialog.getByRole('button', { name: '기각' }))

        expect(await dialog.findByText(message)).toBeInTheDocument()
        expect(dialog.getByRole('button', { name: '기각' })).toBeEnabled()
        expect(screen.getByRole('button', { name: /writer1/ })).toBeInTheDocument()
    })
})
