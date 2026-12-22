import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearArtistPhotos, useArtistPhotos } from './useArtistPhotos'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))
vi.mock('../utils/logError', () => ({ logError: vi.fn() }))

const PHOTO = { source: 'FANART', url: 'https://assets.fanart.tv/fanart/a.jpg' }
const requestedIds = () => api.get.mock.calls.map(([, { params }]) => params.ids)

describe('useArtistPhotos', () => {
    beforeEach(() => {
        clearArtistPhotos()
        api.get.mockReset()
        api.get.mockResolvedValue({ data: [{ itunesArtistId: 1, image: PHOTO }] })
    })

    it('번호를 모아 한 번에 묻고, 번호가 없거나 겹치는 아티스트는 뺌', async () => {
        const { result } = renderHook(() => useArtistPhotos([2, undefined, 1, 1, null]))

        await waitFor(() => expect(result.current.get(1)).toEqual(PHOTO))
        expect(result.current.get(2)).toBeNull()
        expect(requestedIds()).toEqual(['1,2'])
    })

    it('이미 물어본 번호는 사진이 없던 것까지 다시 묻지 않음. 창을 닫았다 열어도 같음', async () => {
        const first = renderHook(({ ids }) => useArtistPhotos(ids), { initialProps: { ids: [1, 2] } })
        await waitFor(() => expect(first.result.current.has(2)).toBe(true))

        first.rerender({ ids: [2, 3] })
        await waitFor(() => expect(first.result.current.has(3)).toBe(true))
        expect(requestedIds()).toEqual(['1,2', '3'])
        first.unmount()

        const second = renderHook(() => useArtistPhotos([1, 3]))
        expect(second.result.current.get(1)).toEqual(PHOTO)
        expect(requestedIds()).toHaveLength(2)
    })

    it('번호가 하나도 없으면 요청하지 않고, 실패하면 비워 두었다가 다음에 다시 물음', async () => {
        renderHook(() => useArtistPhotos([undefined]))
        expect(api.get).not.toHaveBeenCalled()

        api.get.mockRejectedValueOnce(new Error('Network Error'))
        const failed = renderHook(() => useArtistPhotos([1]))
        await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1))
        expect(failed.result.current.has(1)).toBe(false)
        failed.unmount()

        const again = renderHook(() => useArtistPhotos([1]))
        await waitFor(() => expect(again.result.current.get(1)).toEqual(PHOTO))
    })
})
