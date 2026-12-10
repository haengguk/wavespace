import { act, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ListEditorPage from './ListEditorPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const PICKED = Array.from({ length: 6 }, (_, index) => ({
    type: 'SONG',
    itunesId: 100 + index,
    title: `곡 ${index + 1}`,
    artist: '가수',
    imageUrl: null,
}))

// 검색 선택기 대신 고른 결과를 바로 넘기는 단추
vi.mock('../components/lists/ListMusicPicker', () => ({
    default: function PickerStub({ onDone, onClose }) {
        return (
            <button type="button" onClick={() => { onDone(PICKED); onClose() }}>고른 음악 담기</button>
        )
    },
}))

const itemPosts = []
const flush = () => act(() => new Promise((resolve) => { setTimeout(resolve, 20) }))
const itemIdOf = (index) => 1001 + index

async function fillAndSubmit(events) {
    await events.click(screen.getByRole('button', { name: /이 리스트에 음악 담기/ }))
    await events.click(screen.getByRole('button', { name: '고른 음악 담기' }))
    await events.type(screen.getByRole('textbox', { name: /제목/ }), '겨울 노래')
    await events.click(screen.getByRole('button', { name: '리스트 만들기' }))
}

describe('ListEditorPage 항목 저장', () => {
    beforeEach(() => {
        itemPosts.length = 0
        api.post.mockReset()
        api.put.mockReset()
        api.post.mockImplementation((url, body) => {
            if (url === '/api/lists') return Promise.resolve({ data: { id: 50 } })
            return new Promise((resolve, reject) => itemPosts.push({ body, resolve, reject }))
        })
        api.put.mockResolvedValue({ data: [] })
    })

    const renderEditor = () => renderWithProviders(<ListEditorPage />, {
        route: '/lists/new',
        path: '/lists/new',
        user: { id: 1, username: 'me' },
    })

    it('제목 칸은 보이는 필수 표시(*)와 같게 낭독기에도 필수로 알림', () => {
        renderEditor()

        expect(screen.getByRole('textbox', { name: /제목/ })).toHaveAttribute('aria-required', 'true')
    })

    it('새 항목은 동시 4개까지만 추가하고, 끝난 순서와 상관없이 화면 순서대로 순서를 저장', async () => {
        const { events } = renderEditor()
        await fillAndSubmit(events)

        await waitFor(() => expect(itemPosts).toHaveLength(4))
        await flush()
        expect(itemPosts).toHaveLength(4)
        expect(itemPosts.map((post) => post.body.itunesId)).toEqual([100, 101, 102, 103])

        itemPosts[3].resolve({ data: { itemId: itemIdOf(3) } })
        itemPosts[1].resolve({ data: { itemId: itemIdOf(1) } })
        await waitFor(() => expect(itemPosts).toHaveLength(6))
        expect(api.put).not.toHaveBeenCalled()

        ;[5, 0, 4, 2].forEach((index) => itemPosts[index].resolve({ data: { itemId: itemIdOf(index) } }))

        await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
        expect(api.put).toHaveBeenCalledWith('/api/lists/50/items', PICKED.map((_, index) => ({ itemId: itemIdOf(index), note: null })))
    })

    it('하나가 실패하면 새 추가는 멈추고 진행 중인 요청을 기다린 뒤 알리며, 다시 저장하면 남은 항목만 추가', async () => {
        const { events } = renderEditor()
        await fillAndSubmit(events)

        await waitFor(() => expect(itemPosts).toHaveLength(4))
        itemPosts[0].reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        await flush()
        expect(itemPosts).toHaveLength(4)
        expect(screen.queryByText(/리스트를 저장하지 못했습니다/)).not.toBeInTheDocument()

        ;[1, 2, 3].forEach((index) => itemPosts[index].resolve({ data: { itemId: itemIdOf(index) } }))
        expect(await screen.findByText(/리스트는 만들어졌으니 저장을 다시 누르면 이어서 반영합니다/)).toBeInTheDocument()
        expect(api.put).not.toHaveBeenCalled()

        // 단추 문구는 저장 중 문구에서 원래 문구로 늦게 돌아옴
        await events.click(await screen.findByRole('button', { name: '리스트 만들기' }))
        await waitFor(() => expect(itemPosts).toHaveLength(7))
        expect(itemPosts.slice(4).map((post) => post.body.itunesId)).toEqual([100, 104, 105])
        ;[4, 5, 6].forEach((postIndex, order) => {
            const index = [0, 4, 5][order]
            itemPosts[postIndex].resolve({ data: { itemId: itemIdOf(index) } })
        })

        await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
        expect(api.post.mock.calls.filter(([url]) => url === '/api/lists')).toHaveLength(1)
        expect(api.put).toHaveBeenCalledWith('/api/lists/50/items', PICKED.map((_, index) => ({ itemId: itemIdOf(index), note: null })))
    })
})
