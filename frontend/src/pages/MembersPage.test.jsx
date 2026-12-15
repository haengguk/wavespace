import { screen, within } from '@testing-library/react'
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
    })

    it('추천 회원은 첫 화면에만 두고 검색하거나 정렬을 고르면 숨김', async () => {
        api.get.mockImplementation((url) => Promise.resolve({
            data: url.startsWith('/api/users?') ? page([member(1, 'alpha')]) : [{ id: 2, username: 'beta', bio: '', overlappingGenres: [], recentSongs: [], matchPercent: 80 }],
        }))
        const { unmount } = renderWithProviders(<MembersPage />, { route: '/members', user: USER })
        expect(await screen.findByRole('heading', { name: '팔로우할 만한 회원' })).toBeInTheDocument()
        unmount()

        for (const route of ['/members?sort=followers', '/members?q=al', '/members?page=2']) {
            const view = renderWithProviders(<MembersPage />, { route, user: USER })
            expect(await screen.findByText('alpha')).toBeInTheDocument()
            expect(screen.queryByRole('heading', { name: '팔로우할 만한 회원' })).not.toBeInTheDocument()
            view.unmount()
        }
    })

    it('정렬과 관계없이 취향 일치 값이 있는 행에만 퍼센트를 보인다', async () => {
        mockApi([
            member(1, 'alpha', { recentReviewCount: 4, matchPercent: 80 }),
            member(2, 'beta', { recentReviewCount: 2 }),
        ])
        renderWithProviders(<MembersPage />, { route: '/members', user: USER })

        const alpha = (await screen.findByText('alpha')).closest('li')
        expect(alpha).toHaveTextContent('최근 30일 리뷰 4누적 12 · 팔로워 3')
        expect(within(alpha).getAllByText('취향 일치 80%').length).toBeGreaterThan(0)
        expect(screen.getByText('beta').closest('li')).not.toHaveTextContent('취향 일치')
    })

    it('정렬 기준이 된 숫자를 앞에 세우고 소개글과 장르를 함께 보인다', async () => {
        mockApi([member(1, 'alpha', { bio: '조용한 곡을 좋아해요', genres: ['재즈', '클래식'] })])
        const { unmount } = renderWithProviders(<MembersPage />, { route: '/members?sort=followers' })

        const row = (await screen.findByText('alpha')).closest('li')
        expect(row).toHaveTextContent('조용한 곡을 좋아해요')
        expect(row).toHaveTextContent('재즈, 클래식')
        expect(row).toHaveTextContent('팔로워 3리뷰 12')
        unmount()

        renderWithProviders(<MembersPage />, { route: '/members?sort=new' })
        expect((await screen.findByText('alpha')).closest('li')).toHaveTextContent('리뷰 12팔로워 3')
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
