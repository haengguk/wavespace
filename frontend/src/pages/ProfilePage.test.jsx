import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { renderWithProviders } from '../test/render'
import ProfilePage from './ProfilePage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ME = { user: { id: 1, username: '파도' } }
const SONG = { id: 31, itunesTrackId: 1001, title: 'Yellow', artist: 'Coldplay', imageUrl: null, averageRating: 4, reviewCount: 2 }

const RESPONSES = {
    '/api/users/me': { id: 1, username: '파도', bio: '', listenCount: 9, listenLaterCount: 0, listCount: 3, email: 'wave@mail.test', emailVerified: true, hasPassword: true, linkedProviders: [] },
    '/api/users/1': { followerCount: 6, followingCount: 3 },
    '/api/users/me/reviews': [],
    '/api/users/me/posts': [],
    '/api/users/me/liked-songs': [SONG],
    '/api/users/1/picks': [],
    '/api/users/1/activities': { items: [], nextCursor: null },
    '/api/users/1/lists': { content: [], last: true },
    '/api/users/me/rating-stats': { count: 0, average: 0, distribution: [] },
}

const answer = (overrides = {}) => (url) => {
    const table = { ...RESPONSES, ...overrides }
    if (!(url in table)) return Promise.reject(new Error(`예상하지 않은 요청: ${url}`))
    const data = table[url]
    return data instanceof Error ? Promise.reject(data) : Promise.resolve({ data })
}

describe('ProfilePage', () => {
    beforeEach(() => {
        clearListSnapshots()
        api.get.mockReset()
        api.post.mockReset()
        api.get.mockImplementation(answer())
    })

    it('내 정보를 불러오지 못하면 오류 제목을 h1로 두고 경고로 알림', async () => {
        api.get.mockImplementation(answer({ '/api/users/me': new Error('Network Error') }))
        renderWithProviders(<ProfilePage />, { ...ME, route: '/profile' })

        const heading = await screen.findByRole('heading', { level: 1, name: '프로필을 불러오지 못했습니다' })
        expect(screen.getByRole('alert')).toContainElement(heading)
        expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
    })

    it('머리의 숫자를 누르면 그 탭을 열고 탭 자리로 내림', async () => {
        const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
        const { events } = renderWithProviders(<ProfilePage />, { ...ME, route: '/profile?tab=posts' })

        await events.click(await screen.findByRole('button', { name: /^리뷰/ }))

        expect(screen.getByRole('tab', { name: '리뷰' })).toHaveAttribute('aria-selected', 'true')
        expect(scroll).toHaveBeenCalled()
        scroll.mockRestore()
    })

    it('머리에는 리뷰·팔로워·팔로잉만 두고 나머지 개수는 탭 라벨에, 0개면 숫자 없이', async () => {
        renderWithProviders(<ProfilePage />, { ...ME, route: '/profile' })

        expect(await screen.findByRole('button', { name: /^팔로워/ })).toHaveTextContent('6')
        expect(screen.queryByRole('button', { name: /^(들은 기록|좋아요한 곡|게시글)/ })).toBeNull()
        await waitFor(() => expect(screen.getAllByRole('tab').map((tab) => tab.textContent))
            .toEqual(['리뷰', '들은 기록 9', '나중에 듣기', '좋아요한 곡 1', '게시글', '리스트 3']))
    })

    it.each([
        ['프로필 수정', '/profile/edit'],
        ['선호 장르 바꾸기', '/welcome/3'],
    ])('톱니바퀴 메뉴의 %s으로 이동', async (name, path) => {
        const { events, getLocation } = renderWithProviders(<ProfilePage />, { ...ME, route: '/profile' })

        await events.click(await screen.findByRole('button', { name: '프로필 설정' }))
        await events.click(screen.getByRole('menuitem', { name }))

        expect(getLocation().pathname).toBe(path)
    })

    it('리스트 탭을 열었을 때만 새 리스트 링크가 탭 줄과 목록 아래에 하나씩', async () => {
        const list = { id: 7, title: '새벽 산책', itemCount: 1, likeCount: 0, commentCount: 0, previewImages: [] }
        api.get.mockImplementation(answer({ '/api/users/1/lists': { content: [list], last: true } }))
        const { events } = renderWithProviders(<ProfilePage />, { ...ME, route: '/profile' })

        await screen.findByText('작성한 리뷰가 없습니다')
        expect(screen.queryByRole('link', { name: '새 리스트' })).toBeNull()
        await events.click(screen.getByRole('tab', { name: /^리스트/ }))

        expect(await screen.findByText('새벽 산책')).toBeInTheDocument()
        // 화면 폭에 따라 둘 중 하나만 보임
        const links = screen.getAllByRole('link', { name: '새 리스트' })
        expect(links).toHaveLength(2)
        links.forEach((link) => expect(link).toHaveAttribute('href', '/lists/new'))
    })

    it('리스트가 없으면 빈 상태 안에 만들기 단추', async () => {
        renderWithProviders(<ProfilePage />, { ...ME, route: '/profile?tab=lists' })

        expect(await screen.findByRole('link', { name: '리스트 만들기' })).toHaveAttribute('href', '/lists/new')
    })

    it('평가가 없으면 평점 구역을 그리지 않음', async () => {
        renderWithProviders(<ProfilePage />, { ...ME, route: '/profile' })

        expect(await screen.findByText('작성한 리뷰가 없습니다')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('region', { name: '평점' })).toBeNull())
    })

    it('좋아요 취소 단추 이름에 곡명이 들어가고, 취소 뒤 되돌리기로 다시 좋아요함', async () => {
        api.post.mockResolvedValue({})
        const { events } = renderWithProviders(<ProfilePage />, { ...ME, route: '/profile?tab=liked' })

        await events.click(await screen.findByRole('button', { name: 'Yellow 좋아요 취소' }))

        expect(api.post).toHaveBeenCalledWith('/api/songs/31/like')
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Yellow 좋아요 취소' })).toBeNull())
        const toast = screen.getByText('좋아요를 취소했습니다.').parentElement
        await events.click(within(toast).getByRole('button', { name: '되돌리기' }))

        expect(api.post).toHaveBeenCalledTimes(2)
        expect(await screen.findByRole('button', { name: 'Yellow 좋아요 취소' })).toBeInTheDocument()
    })
})
