import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ListDetailPage from './ListDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const OWNER = { id: 1, username: 'me' }

const emptyList = (overrides) => ({
    id: 7,
    title: '빈 리스트',
    description: '',
    owner: OWNER,
    items: [],
    itemCount: 0,
    likeCount: 0,
    commentCount: 0,
    liked: false,
    ranked: false,
    private: false,
    updatedAt: '2026-12-10T10:00:00',
    ...overrides,
})

const serve = (list) => {
    api.get.mockImplementation((url) => Promise.resolve({
        data: url === '/api/lists/7' ? list : { content: [], last: true, totalElements: 0 },
    }))
}

const renderPage = () => renderWithProviders(<ListDetailPage />, { route: '/lists/7', path: '/lists/:listId', user: OWNER })

describe('ListDetailPage 빈 리스트 안내', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('공개 리스트는 항목을 담으면 공개된다고 안내', async () => {
        serve(emptyList())
        renderPage()

        expect(await screen.findByText('아직 담긴 항목이 없습니다')).toBeInTheDocument()
        expect(screen.getByText(/곡이나 앨범을 담으면 모두에게 공개됩니다/)).toBeInTheDocument()
    })

    it('비공개 리스트는 담아도 나만 볼 수 있다고 안내하고 공개된다고 말하지 않음', async () => {
        serve(emptyList({ private: true }))
        renderPage()

        expect(await screen.findByText('비공개 리스트라 곡이나 앨범을 담아도 나만 볼 수 있습니다.')).toBeInTheDocument()
        expect(screen.queryByText(/모두에게 공개됩니다/)).not.toBeInTheDocument()
    })
})
