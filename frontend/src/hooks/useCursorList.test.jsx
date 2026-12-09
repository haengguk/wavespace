import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import { useCursorList } from './useCursorList'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

function CursorListProbe({ url }) {
    const { items, hasMore, loadMore } = useCursorList(url, 10, { restore: false })
    return (
        <div>
            <ul>{items.map((item) => <li key={item.id}>{item.title}</li>)}</ul>
            {hasMore && <button type="button" onClick={loadMore}>더 보기</button>}
        </div>
    )
}

describe('useCursorList', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('loadMore 연타 시 중복 요청을 보내지 않고 AbortSignal을 전달함', async () => {
        let resolveMore
        api.get
            .mockResolvedValueOnce({ data: { items: [{ id: 1, title: '첫 항목' }], nextCursor: 'c2' } })
            .mockImplementationOnce(() => new Promise((resolve) => { resolveMore = resolve }))

        renderWithProviders(<CursorListProbe url="/api/test/cursor" />)

        expect(await screen.findByText('첫 항목')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/test/cursor', expect.objectContaining({
            params: { size: 10 },
            signal: expect.any(AbortSignal),
        }))

        const button = screen.getByRole('button', { name: '더 보기' })
        fireEvent.click(button)
        fireEvent.click(button)

        expect(api.get).toHaveBeenCalledTimes(2)
        expect(api.get).toHaveBeenLastCalledWith('/api/test/cursor', expect.objectContaining({
            params: { size: 10, cursor: 'c2' },
            signal: expect.any(AbortSignal),
        }))

        await act(async () => {
            resolveMore({ data: { items: [{ id: 2, title: '둘째 항목' }], nextCursor: null } })
            await Promise.resolve()
        })

        expect(await screen.findByText('둘째 항목')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
    })
})
