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
    '/api/users/me': { id: 1, username: '파도', bio: '', listenCount: 0, email: 'wave@mail.test', emailVerified: true, hasPassword: true, linkedProviders: [] },
    '/api/users/1': { followerCount: 0, followingCount: 0 },
    '/api/users/me/reviews': [],
    '/api/users/me/posts': [],
    '/api/users/me/liked-songs': [SONG],
    '/api/users/1/picks': [],
    '/api/users/1/activities': { items: [], nextCursor: null },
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
