import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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

const sampleItem = (id) => ({
    itemId: id,
    position: id,
    type: 'SONG',
    title: `곡 ${id}`,
    artist: '아티스트',
    imageUrl: '',
    releaseYear: 2024,
    genre: 'Rock',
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

describe('ListDetailPage 상세 구성', () => {
    const originalShare = navigator.share

    beforeEach(() => {
        api.get.mockReset()
    })

    afterEach(() => {
        Object.defineProperty(navigator, 'share', { value: originalShare, configurable: true, writable: true })
    })

    it('공유 API가 있으면 머리에 공유를 두되 넓은 화면은 링크 복사만, 설명은 3줄로 접음', async () => {
        Object.defineProperty(navigator, 'share', { value: vi.fn(), configurable: true, writable: true })
        serve(emptyList({
            title: '출근길에 듣기 좋은 곡',
            description: '설명 본문입니다.',
            items: [sampleItem(1)],
            itemCount: 1,
        }))
        renderPage()

        const head = await screen.findByRole('region', { name: '리스트 정보' })
        expect(within(head).getByRole('button', { name: '링크 복사' })).toHaveClass('max-lg:hidden')
        expect(within(head).getByRole('button', { name: '공유' })).toHaveClass('lg:hidden')
        expect(screen.getByText('설명 본문입니다.')).toHaveClass('line-clamp-3')
        expect(screen.queryByRole('navigation', { name: '리스트 항목 페이지' })).not.toBeInTheDocument()
    })
})

describe('ListDetailPage 격자 번호 배지와 미리듣기', () => {
    const playable = (id) => ({ ...sampleItem(id), itunesId: 1000 + id })

    beforeEach(() => {
        api.get.mockReset()
    })

    it('리스트 순서로 볼 때 커버마다 번호와 미리듣기 단추를 둠', async () => {
        serve(emptyList({ items: [playable(1), playable(2)], itemCount: 2 }))
        renderPage()

        expect(await screen.findByText('1번', { exact: false })).toBeInTheDocument()
        expect(screen.getByText('2번', { exact: false })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
    })

    it('순위 리스트는 번호를 순위로 읽음', async () => {
        serve(emptyList({ items: [playable(1)], itemCount: 1, ranked: true }))
        renderWithProviders(<ListDetailPage />, { route: '/lists/7?view=grid', path: '/lists/:listId', user: OWNER })

        expect(await screen.findByText('1위', { exact: false })).toBeInTheDocument()
    })

    it('다른 정렬로 바꾸면 번호를 숨김', async () => {
        serve(emptyList({ items: [playable(1), playable(2)], itemCount: 2 }))
        renderWithProviders(<ListDetailPage />, { route: '/lists/7?sort=title', path: '/lists/:listId', user: OWNER })

        expect(await screen.findByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
        expect(screen.queryByText('1번', { exact: false })).not.toBeInTheDocument()
    })
})
