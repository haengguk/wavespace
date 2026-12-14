import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ListDetailPage from './ListDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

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
        expect(within(head).getByRole('button', { name: '링크 복사' }).closest('.max-lg\\:hidden')).not.toBeNull()
        expect(within(head).getByRole('button', { name: '공유' }).closest('.lg\\:hidden')).not.toBeNull()
        expect(screen.getByText('설명 본문입니다.')).toHaveClass('line-clamp-3')
        expect(screen.queryByRole('navigation', { name: '리스트 항목 페이지' })).not.toBeInTheDocument()
    })
})

describe('ListDetailPage 더 보기 메뉴와 아래쪽 구성', () => {
    const OTHER = { id: 99, username: 'other' }
    const open = (user) => renderWithProviders(<ListDetailPage />, { route: '/lists/7', path: '/lists/:listId', user })

    beforeEach(() => {
        api.get.mockReset()
        api.delete.mockReset()
    })

    it('내 리스트는 수정·삭제, 남의 리스트는 신고, 로그인 전에는 메뉴가 없음', async () => {
        serve(emptyList({ items: [sampleItem(1)], itemCount: 1 }))
        const mine = open(OWNER)
        await mine.events.click(await screen.findByRole('button', { name: '더 보기' }))
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['수정', '삭제'])
        await mine.events.click(screen.getByRole('menuitem', { name: '수정' }))
        expect(mine.getLocation().pathname).toBe('/lists/7/edit')
        mine.unmount()

        const other = open(OTHER)
        await other.events.click(await screen.findByRole('button', { name: '더 보기' }))
        await other.events.click(screen.getByRole('menuitem', { name: '신고' }))
        expect(screen.getByRole('heading', { name: '콘텐츠 신고' })).toBeInTheDocument()
        other.unmount()

        open(null)
        expect(await screen.findByRole('region', { name: '리스트 정보' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    })

    it('삭제는 확인을 거치고 취소하면 초점이 메뉴 단추로 돌아옴', async () => {
        serve(emptyList({ items: [sampleItem(1)], itemCount: 1 }))
        api.delete.mockResolvedValue({})
        const { events, getLocation } = open(OWNER)
        const ask = async () => {
            await events.click(await screen.findByRole('button', { name: '더 보기' }))
            await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        }

        await ask()
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('button', { name: '더 보기' })).toHaveFocus()

        await ask()
        await events.click(screen.getByRole('button', { name: '삭제' }))
        expect(api.delete).toHaveBeenCalledWith('/api/lists/7')
        await waitFor(() => expect(getLocation().pathname).toBe('/lists'))
    })

    it('작성자의 다른 리스트는 댓글 아래에 작성자 이름 없이 두고, 지금 리스트는 뺌', async () => {
        const row = (id, title) => ({ id, title, description: '', ranked: false, private: false, itemCount: 2, likeCount: 0, commentCount: 0, previewImages: [], owner: OWNER })
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/lists/7'
                ? emptyList({ items: [sampleItem(1)], itemCount: 1 })
                : { content: url.startsWith('/api/users/1/lists') ? [row(7, '빈 리스트'), row(3, '나의 list')] : [], last: true },
        }))
        open(OTHER)

        const others = await screen.findByRole('region', { name: 'me님의 다른 리스트' })
        const link = await within(others).findByRole('link', { name: '나의 list' })
        expect(link).toHaveAttribute('href', '/lists/3')
        expect(within(others).getAllByRole('listitem')).toHaveLength(1)
        expect(within(others).queryByRole('link', { name: 'me' })).not.toBeInTheDocument()
        const comments = screen.getByRole('region', { name: /^댓글/ })
        expect(comments.compareDocumentPosition(others) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
})

describe('ListDetailPage 격자 번호 배지와 미리듣기', () => {
    const playable = (id) => ({ ...sampleItem(id), itunesId: 1000 + id })

    beforeEach(() => {
        api.get.mockReset()
    })

    it('순위가 아닌 리스트는 번호 없이 커버와 미리듣기 단추, 메모를 둠', async () => {
        serve(emptyList({ items: [{ ...playable(1), note: '첫 곡은 크게' }, playable(2)], itemCount: 2 }))
        renderPage()

        expect(await screen.findByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
        expect(screen.getByText('첫 곡은 크게')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /^곡 1/ })).toBeInTheDocument()
        expect(screen.queryByText('1위', { exact: false })).not.toBeInTheDocument()
    })

    it('순위 리스트도 격자로 열고 번호를 순위로 읽음', async () => {
        serve(emptyList({ items: [playable(1)], itemCount: 1, ranked: true }))
        renderWithProviders(<ListDetailPage />, { route: '/lists/7', path: '/lists/:listId', user: OWNER })

        expect(await screen.findByText('1위', { exact: false })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
    })

    it('다른 정렬로 바꾸면 번호를 숨김', async () => {
        serve(emptyList({ items: [playable(1), playable(2)], itemCount: 2, ranked: true }))
        renderWithProviders(<ListDetailPage />, { route: '/lists/7?sort=title', path: '/lists/:listId', user: OWNER })

        expect(await screen.findByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
        expect(screen.queryByText('1위', { exact: false })).not.toBeInTheDocument()
    })
})
