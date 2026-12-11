import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import MembersPage from './MembersPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const USER = { id: 7, username: 'listener', role: 'USER' }

const member = (id, username, extra = {}) => ({
    id,
    username,
    avatarPath: null,
    bio: null,
    reviewCount: 12,
    followerCount: 3,
    genres: [],
    followedByMe: false,
    recentReviewCount: null,
    matchPercent: null,
    ...extra,
})

const page = (items) => ({ items, page: 0, size: 20, totalElements: items.length, totalPages: items.length ? 1 : 0 })

function mockApi(items) {
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/users?')) return Promise.resolve({ data: page(items) })
        return Promise.resolve({ data: [] })
    })
}

const listCalls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/users?'))
const openSort = (events) => events.click(screen.getByRole('combobox', { name: /^정렬/ }))
const sortOptions = () => screen.getAllByRole('option').map((option) => option.textContent)

describe('MembersPage 취향이 비슷한 순', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('비로그인에게는 정렬 선택지가 없고 주소에 있어도 활발한 순으로 읽는다', async () => {
        mockApi([member(1, 'alpha')])
        const { events } = renderWithProviders(<MembersPage />, { route: '/members?sort=taste' })

        expect(await screen.findByText('alpha')).toBeInTheDocument()
        await openSort(events)
        expect(sortOptions()).toEqual(['활발한 순', '팔로워 많은 순', '최근 가입 순'])
        expect(listCalls()).toEqual(['/api/users?sort=active&page=0&size=20'])
    })

    it('로그인하면 선택지가 생기고, 고르면 안내 줄과 함께 취향 순으로 다시 읽는다', async () => {
        mockApi([member(1, 'alpha', { matchPercent: 80 })])
        const { events } = renderWithProviders(<MembersPage />, { route: '/members', user: USER })

        await screen.findByText('alpha')
        await openSort(events)
        expect(sortOptions()).toEqual(['활발한 순', '팔로워 많은 순', '최근 가입 순', '취향이 비슷한 순'])
        await events.click(screen.getByRole('option', { name: '취향이 비슷한 순' }))

        expect(listCalls()).toContain('/api/users?sort=taste&page=0&size=20')
        expect(screen.getAllByText('같이 평가한 아티스트가 5팀 이상인 회원만 나옵니다. 매일 새벽에 다시 계산합니다.').length)
            .toBeGreaterThan(0)
        // 추천 맨 앞이 취향 이웃이라 취향 순에서는 추천 카드를 다시 보이지 않음
        expect(screen.queryByRole('region', { name: '팔로우할 만한 회원' })).not.toBeInTheDocument()
    })

    it('정렬과 관계없이 취향 일치 값이 있는 행에만 퍼센트를 보인다', async () => {
        mockApi([
            member(1, 'alpha', { recentReviewCount: 4, matchPercent: 80 }),
            member(2, 'beta', { recentReviewCount: 2 }),
        ])
        renderWithProviders(<MembersPage />, { route: '/members', user: USER })

        const alpha = (await screen.findByText('alpha')).closest('li')
        expect(alpha).toHaveTextContent('최근 30일 리뷰 4 · 취향 일치 80% · 리뷰 12 · 팔로워 3')
        expect(screen.getByText('beta').closest('li')).not.toHaveTextContent('취향 일치')
    })

    it('이웃이 없으면 빈 상태에서 활발한 순으로 돌려보낸다', async () => {
        mockApi([])
        const { events } = renderWithProviders(<MembersPage />, { route: '/members?sort=taste', user: USER })

        expect(await screen.findByText('아직 취향이 비슷한 회원을 찾지 못했습니다')).toBeInTheDocument()
        expect(screen.getByText('평가한 아티스트가 겹치는 회원이 생기면 여기에 나타납니다.')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '활발한 순으로 보기' }))

        expect(listCalls().at(-1)).toBe('/api/users?sort=active&page=0&size=20')
    })

    it('세션을 복구하는 동안은 목록을 읽지 않는다', () => {
        mockApi([])
        renderWithProviders(<MembersPage />, {
            route: '/members?sort=taste',
            auth: { status: 'loading', loading: true },
        })

        expect(listCalls()).toEqual([])
    })
})
