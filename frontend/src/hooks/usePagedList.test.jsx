import { act, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearListSnapshots } from './useListSnapshot'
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
        // MemoryRouter 첫 진입은 POP이라 같은 주소의 이전 테스트 스냅숏이 복원되지 않도록 비움
        clearListSnapshots()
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

    it('refresh는 읽은 페이지 범위를 처음부터 다시 받아 통째로 교체', async () => {
        api.get
            .mockResolvedValueOnce({ data: { content: [{ id: 5 }, { id: 4 }], last: false } })
            .mockResolvedValueOnce({ data: { content: [{ id: 3 }, { id: 2 }], last: false } })
            // 앞에 새 항목(6)이 끼어 경계가 한 칸 밀린 상태
            .mockResolvedValueOnce({ data: { content: [{ id: 6 }, { id: 5 }], last: false } })
            .mockResolvedValueOnce({ data: { content: [{ id: 4 }, { id: 3 }], last: false } })

        const { result } = renderHook(() => usePagedList('/api/reviews?songId=1', 2), { wrapper })
        await waitFor(() => expect(result.current.items).toHaveLength(2))
        act(() => result.current.loadMore())
        await waitFor(() => expect(result.current.items).toHaveLength(4))

        act(() => result.current.refresh())

        await waitFor(() => expect(result.current.items).toEqual([{ id: 6 }, { id: 5 }, { id: 4 }, { id: 3 }]))
        expect(result.current.page).toBe(1)
        expect(result.current.last).toBe(false)
        expect(api.get.mock.calls.slice(2).map(([, config]) => config.params)).toEqual([
            { page: 0, size: 2 },
            { page: 1, size: 2 },
        ])
    })

    it('refresh 중 마지막 페이지를 만나면 거기서 멈춤', async () => {
        api.get
            .mockResolvedValueOnce({ data: { content: [{ id: 3 }, { id: 2 }], last: false } })
            .mockResolvedValueOnce({ data: { content: [{ id: 1 }], last: true } })
            .mockResolvedValueOnce({ data: { content: [{ id: 2 }, { id: 1 }], last: true } })

        const { result } = renderHook(() => usePagedList('/api/reviews?songId=1', 2), { wrapper })
        await waitFor(() => expect(result.current.items).toHaveLength(2))
        act(() => result.current.loadMore())
        await waitFor(() => expect(result.current.last).toBe(true))

        act(() => result.current.refresh())

        await waitFor(() => expect(result.current.items).toEqual([{ id: 2 }, { id: 1 }]))
        expect(result.current.page).toBe(0)
        expect(api.get).toHaveBeenCalledTimes(3)
    })
})
