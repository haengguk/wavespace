import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../../api/axios'
import { announceReportsChanged } from '../../../hooks/useAdminPendingCount'
import { renderWithProviders } from '../../../test/render'
import { durationParts } from '../reportLabels'
import ReportsSummary from './ReportsSummary'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn() } }))

const OPEN_KEY = 'wavespace_admin_reports_summary'
const DATES = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']
const points = (values) => DATES.map((date, index) => ({ date, value: values[index] ?? 0 }))

const summary = (patch = {}) => ({
    generatedAt: '2026-12-16T12:00:00',
    range: { days: 7, from: '2026-12-10', to: '2026-12-16', previousFrom: '2026-12-03' },
    unit: 'DAY',
    pendingTargets: 1,
    oldestPendingAt: '2026-12-15T08:00:00',
    received: { value: 3, previous: 1 },
    handledTargets: 2,
    medianHandlingMinutes: 2190,
    handledWithinDay: { count: 1, of: 2, ratio: null },
    queue: { start: 1, received: 3, hidden: 2, dismissed: 1, end: 1 },
    reasons: [
        { reason: 'ABUSE', points: points([0, 0, 0, 2]) },
        { reason: 'SPAM', points: points([0, 0, 0, 0, 0, 1]) },
        { reason: 'COPYRIGHT', points: points([]) },
        { reason: 'PRIVACY', points: points([]) },
        { reason: 'OTHER', points: points([]) },
    ],
    ...patch,
})

const mockSummary = (data = summary()) => api.get.mockResolvedValue({ data })
// 숫자는 자리마다 따로 그려져 카드 전체 글로 확인
const cardText = (label) => screen.getByText(label).parentElement.textContent

describe('ReportsSummary', () => {
    beforeEach(() => {
        api.get.mockReset()
        localStorage.setItem(OPEN_KEY, 'open')
    })
    afterEach(() => localStorage.removeItem(OPEN_KEY))

    it('대기·접수·처리 시간·가장 오래 기다린 신고와 24시간 처리율을 보인다', async () => {
        mockSummary()
        renderWithProviders(<ReportsSummary />)

        expect(await screen.findByText('처리 대기 대상')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/admin/stats/reports?range=30', expect.anything())
        expect(cardText('처리 대기 대상')).toContain('1개신고 1건')
        expect(screen.getByText(/이전 7일 1건보다/)).toBeInTheDocument()
        // 중앙값 2,190분은 시간 단위로 내림, 가장 오래 기다린 신고는 28시간째
        expect(cardText('처리 시간 중앙값')).toContain('36시간처리 2번 기준')
        expect(cardText('가장 오래 기다린 신고')).toContain('28시간12월 15일 08:00 접수')
        // 처리 10번 전에는 비율 대신 n/N, 목표 판정 없음
        const meter = screen.getByRole('meter', { name: '첫 신고부터 24시간 안에 처리' })
        expect(meter).toHaveAttribute('aria-valuetext', '1/2')
        expect(screen.queryByText('목표 아래')).not.toBeInTheDocument()
        expect(screen.getByText('가장 많은 사유는 욕설·혐오 (2건)')).toBeInTheDocument()
    })

    it('대기열 변화는 기간 초부터 지금까지 더하고 뺀다', async () => {
        mockSummary()
        renderWithProviders(<ReportsSummary />)

        const table = await screen.findByRole('table', { name: /신고 대기열 변화/ })
        const rows = within(table).getAllByRole('row').slice(1).map((row) => row.textContent)
        // 단계 | 변화 | 누적
        expect(rows).toEqual(['기간 초—1건', '접수+3건4건', '숨김−2건2건', '기각−1건1건', '지금—1건'])
    })

    it('처리가 10번 이상이고 90%에 못 미치면 목표 아래로 표시한다', async () => {
        mockSummary(summary({ handledTargets: 20, handledWithinDay: { count: 15, of: 20, ratio: 0.75 } }))
        renderWithProviders(<ReportsSummary />)

        const meter = await screen.findByRole('meter', { name: '첫 신고부터 24시간 안에 처리' })
        expect(meter).toHaveAttribute('aria-valuetext', '75%, 목표 아래')
    })

    it('대기와 처리가 없으면 빈 값을 글로 알린다', async () => {
        mockSummary(summary({
            pendingTargets: 0,
            oldestPendingAt: null,
            handledTargets: 0,
            medianHandlingMinutes: null,
            handledWithinDay: { count: 0, of: 0, ratio: null },
            queue: { start: 0, received: 0, hidden: 0, dismissed: 0, end: 0 },
            reasons: summary().reasons.map((item) => ({ ...item, points: points([]) })),
        }))
        renderWithProviders(<ReportsSummary />)

        expect(await screen.findAllByText('대기 중인 신고 없음')).toHaveLength(2)
        expect(screen.getAllByText('이 기간에 처리한 신고가 없습니다')).toHaveLength(2)
        expect(screen.queryByRole('meter')).not.toBeInTheDocument()
        // 0뿐인 대기열과 빈 사유 그림에는 표 단추를 두지 않음
        expect(screen.queryByRole('button', { name: '표로 보기' })).not.toBeInTheDocument()
    })

    it('접어 둔 채로 열면 부르지 않고, 펼치면 부르고 선택을 기억한다', async () => {
        localStorage.setItem(OPEN_KEY, 'closed')
        mockSummary()
        renderWithProviders(<ReportsSummary />)

        const toggle = screen.getByRole('button', { name: '요약' })
        expect(toggle).toHaveAttribute('aria-expanded', 'false')
        expect(api.get).not.toHaveBeenCalled()
        expect(screen.queryByRole('radiogroup', { name: '요약 기간' })).not.toBeInTheDocument()

        await userEvent.click(toggle)
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(await screen.findByText('처리 대기 대상')).toBeInTheDocument()
        expect(localStorage.getItem(OPEN_KEY)).toBe('open')
    })

    it('기간을 바꾸거나 신고를 처리하면 다시 부른다', async () => {
        mockSummary()
        renderWithProviders(<ReportsSummary />)
        await screen.findByText('처리 대기 대상')

        await userEvent.click(screen.getByRole('radio', { name: '7일' }))
        await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/api/admin/stats/reports?range=7', expect.anything()))

        const calls = api.get.mock.calls.length
        act(() => announceReportsChanged())
        await waitFor(() => expect(api.get.mock.calls.length).toBe(calls + 1))
    })
})

describe('durationParts', () => {
    it('한 시간 전은 분, 이틀 전은 시간, 그 뒤는 일로 내림', () => {
        expect(durationParts(null)).toEqual({ value: null, unit: '' })
        expect(durationParts(42.4)).toEqual({ value: 42, unit: '분' })
        expect(durationParts(60)).toEqual({ value: 1, unit: '시간' })
        expect(durationParts(2879)).toEqual({ value: 47, unit: '시간' })
        expect(durationParts(2880)).toEqual({ value: 2, unit: '일' })
    })
})
