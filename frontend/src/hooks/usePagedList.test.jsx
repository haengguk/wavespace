import { act, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { usePagedList } from './usePagedList'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const wrapper = ({ children }) => <MemoryRouter>{children}</MemoryRouter>

const deferred = () => {
    let resolve
    const promise = new Promise((res) => { resolve = res })
    return { promise, resolve }
}

describe('usePagedList', () => {
    beforeEach(() => {
        api.get.mockReset()
        sessionStorage.clear()
    })

    it('url이 바뀌면 느린 이전 응답을 버리고 최신 응답만 반영', async () => {
        const first = deferred()
        const second = deferred()
        api.get
            .mockReturnValueOnce(first.promise)
            .mockReturnValueOnce(second.promise)

        const { result, rerender } = renderHook(({ url }) => usePagedList(url, 10), {
            initialProps: { url: '/api/lists?sort=popular' },
            wrapper,
        })

        rerender({ url: '/api/lists?sort=recent' })

        await act(async () => {
            second.resolve({ data: { content: [{ id: 2 }], last: true } })
            await second.promise
        })
        await waitFor(() => expect(result.current.items).toEqual([{ id: 2 }]))

        await act(async () => {
            first.resolve({ data: { content: [{ id: 1 }], last: true } })
            await first.promise
        })
        expect(result.current.items).toEqual([{ id: 2 }])
    })

    it('loadMore 진행 중 연속 호출은 중복 요청하지 않음', async () => {
        const page1 = deferred()
        api.get
            .mockResolvedValueOnce({ data: { content: [{ id: 1 }], last: false } })
            .mockReturnValueOnce(page1.promise)

        const { result } = renderHook(() => usePagedList('/api/lists?sort=popular', 10), { wrapper })
        await waitFor(() => expect(result.current.items).toEqual([{ id: 1 }]))

        act(() => {
            result.current.loadMore()
            result.current.loadMore()
        })
        expect(api.get).toHaveBeenCalledTimes(2)

        await act(async () => {
            page1.resolve({ data: { content: [{ id: 2 }], last: true } })
            await page1.promise
        })
        await waitFor(() => expect(result.current.items).toEqual([{ id: 1 }, { id: 2 }]))
    })
})
