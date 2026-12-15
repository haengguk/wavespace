import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ConcertsPage from './ConcertsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const concertUrls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/concerts'))
const lastQuery = () => new URLSearchParams(concertUrls().at(-1).split('?')[1])

describe('ConcertsPage 주소와 조건', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } })
    })

    it('주소의 상태·검색어·쪽으로 탭과 API 조건을 정하고 쪽은 0부터 셈', async () => {
        renderWithProviders(<ConcertsPage />, { route: '/concerts?status=past&q=아이유&page=3&period=nope' })

        expect(await screen.findByRole('radio', { name: '지난 공연' })).toBeChecked()
        await vi.waitFor(() => expect(concertUrls()).not.toHaveLength(0))
        const query = lastQuery()
        expect(query.get('status')).toBe('PAST')
        expect(query.get('q')).toBe('아이유')
        expect(query.get('page')).toBe('2')
        // 모르는 기간 값은 무시해 날짜 조건이 붙지 않음
        expect(query.has('from')).toBe(false)
    })

    it('상태를 바꾸면 1쪽으로 돌아가고 다른 조건은 주소에 남음', async () => {
        const { events, getLocation } = renderWithProviders(<ConcertsPage />, { route: '/concerts?status=past&q=아이유&page=3' })

        await events.click(await screen.findByRole('radio', { name: '공연 중' }))

        const params = new URLSearchParams(getLocation().search)
        expect(params.get('status')).toBe('ongoing')
        expect(params.get('q')).toBe('아이유')
        expect(params.has('page')).toBe(false)
        await vi.waitFor(() => expect(lastQuery().get('page')).toBe('0'))
    })

    it('기본 상태로 돌아오면 상태가 주소에서 빠짐', async () => {
        const { events, getLocation } = renderWithProviders(<ConcertsPage />, { route: '/concerts?status=ongoing' })

        await events.click(await screen.findByRole('radio', { name: '다가오는 공연' }))

        expect(getLocation().search).toBe('')
    })

    it('내한 공연 알약을 누르면 주소와 API 조건에 더하고, 다시 누르면 뺌', async () => {
        const { events, getLocation } = renderWithProviders(<ConcertsPage />, { route: '/concerts?period=month&page=2' })
        const chip = await screen.findByRole('button', { name: '내한 공연' })
        expect(chip).toHaveAttribute('aria-pressed', 'false')
        expect(lastQuery().has('foreignTour')).toBe(false)

        await events.click(chip)
        expect(chip).toHaveAttribute('aria-pressed', 'true')
        expect(new URLSearchParams(getLocation().search).get('foreign')).toBe('1')
        await vi.waitFor(() => expect(lastQuery().get('foreignTour')).toBe('true'))
        // 다른 조건은 남고 쪽만 처음으로
        expect(lastQuery().has('from')).toBe(true)
        expect(lastQuery().get('page')).toBe('0')

        await events.click(chip)
        expect(getLocation().search).toBe('?period=month')
        await vi.waitFor(() => expect(lastQuery().has('foreignTour')).toBe(false))
    })

    it('내한 공연이 없으면 필터를 초기화해 모든 공연으로 돌아감', async () => {
        const { events, getLocation } = renderWithProviders(<ConcertsPage />, { route: '/concerts?foreign=1' })

        expect(await screen.findByText('조건에 맞는 공연이 없습니다')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '필터 초기화' }))

        expect(getLocation().search).toBe('')
        expect(screen.getByRole('button', { name: '내한 공연' })).toHaveAttribute('aria-pressed', 'false')
    })
})
