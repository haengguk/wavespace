import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import HomeSidebar from './HomeSidebar'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const USER = { id: 7, username: 'listener', role: 'USER' }

// 다른 패널은 비워 숨기고 이번 주 디깅 요약만 바꿔 가며 확인
function mockSummary(summary) {
    api.get.mockImplementation((url) => {
        if (url === '/api/dig/weekly/summary') {
            return summary instanceof Error ? Promise.reject(summary) : Promise.resolve({ data: summary })
        }
        return Promise.resolve({ data: { content: [] } })
    })
}

const digPanel = async (title) => (await screen.findByRole('heading', { name: title })).closest('section')

describe('HomeSidebar 디깅 패널', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('이번 주 묶음에 남은 곡이 있으면 남은 수와 이어서 듣기를 보여 줌', async () => {
        mockSummary({ status: 'READY', weekStart: '2026-12-07', total: 15, remaining: 9, saved: 4, rated: 1 })
        renderWithProviders(<HomeSidebar />, { user: USER })

        const panel = await digPanel('이번 주 디깅')
        expect(within(panel).getByText('15곡 중 9곡이 남았습니다.')).toBeInTheDocument()
        expect(within(panel).getByRole('link', { name: '이어서 듣기' })).toHaveAttribute('href', '/dig/weekly')
        expect(api.get).toHaveBeenCalledWith('/api/dig/weekly/summary', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    })

    it('아직 한 곡도 판단하지 않았으면 디깅 시작으로 이번 주 탭에 보냄', async () => {
        mockSummary({ status: 'READY', weekStart: '2026-12-07', total: 15, remaining: 15, saved: 0, rated: 0 })
        renderWithProviders(<HomeSidebar />, { user: USER })

        const panel = await digPanel('이번 주 디깅')
        expect(within(panel).getByRole('link', { name: '디깅 시작' })).toHaveAttribute('href', '/dig/weekly')
    })

    it('모두 들었으면 내 취향 디깅으로 보냄', async () => {
        mockSummary({ status: 'DONE', weekStart: '2026-12-07', total: 15, remaining: 0, saved: 4, rated: 1 })
        renderWithProviders(<HomeSidebar />, { user: USER })

        const panel = await digPanel('이번 주 디깅')
        expect(within(panel).getByText('이번 주 디깅을 모두 들었습니다.')).toBeInTheDocument()
        expect(within(panel).getByRole('link', { name: '내 취향으로 디깅하기' })).toHaveAttribute('href', '/dig')
    })

    it.each([
        ['묶음이 없으면', { status: 'NONE', weekStart: null, total: null, remaining: null, saved: null, rated: null }],
        ['요약을 읽지 못하면', new Error('network')],
    ])('%s 기존 고정 안내를 그대로 보여 줌', async (_, summary) => {
        mockSummary(summary)
        renderWithProviders(<HomeSidebar />, { user: USER })

        const panel = await digPanel('디깅')
        expect(within(panel).getByText('모르는 곡을 30초씩 듣고 넘기거나 담아 보세요.')).toBeInTheDocument()
        expect(within(panel).getByRole('link', { name: '디깅 시작' })).toHaveAttribute('href', '/dig')
        expect(screen.queryByRole('heading', { name: '이번 주 디깅' })).toBeNull()
    })
})
