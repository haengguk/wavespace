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

        expect(await screen.findByRole('tab', { name: '지난 공연' })).toHaveAttribute('aria-selected', 'true')
        await vi.waitFor(() => expect(concertUrls()).not.toHaveLength(0))
        const query = lastQuery()
        expect(query.get('status')).toBe('PAST')
        expect(query.get('q')).toBe('아이유')
        expect(query.get('page')).toBe('2')
        // 모르는 기간 값은 무시해 날짜 조건이 붙지 않음
        expect(query.has('from')).toBe(false)
    })

    it('탭을 바꾸면 1쪽으로 돌아가고 다른 조건은 주소에 남음', async () => {
        const { events, getLocation } = renderWithProviders(<ConcertsPage />, { route: '/concerts?status=past&q=아이유&page=3' })

        await events.click(await screen.findByRole('tab', { name: '공연 중' }))

        const params = new URLSearchParams(getLocation().search)
        expect(params.get('status')).toBe('ongoing')
        expect(params.get('q')).toBe('아이유')
        expect(params.has('page')).toBe(false)
        await vi.waitFor(() => expect(lastQuery().get('page')).toBe('0'))
    })

    it('기본 탭으로 돌아오면 상태가 주소에서 빠짐', async () => {
        const { events, getLocation } = renderWithProviders(<ConcertsPage />, { route: '/concerts?status=ongoing' })

        await events.click(await screen.findByRole('tab', { name: '다가오는 공연' }))

        expect(getLocation().search).toBe('')
    })
})
