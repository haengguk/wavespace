import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import useRatePreviews from './useRatePreviews'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const songs = (count) => Array.from({ length: count }, (_, index) => ({ trackId: index + 1 }))
const LONG = songs(120)
const idsOf = ([url]) => url.split('ids=')[1].split(',').map(Number)

describe('useRatePreviews', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({ data: idsOf([url]).map((id) => ({ itunesTrackId: id, previewUrl: `https://example.test/${id}.m4a` })) }))
    })

    it('한꺼번에 되살아난 긴 목록은 서버가 받는 50곡씩 나누어 조회', async () => {
        const { result } = renderHook(() => useRatePreviews(LONG))
        await waitFor(() => expect(Object.keys(result.current)).toHaveLength(120))
        expect(api.get.mock.calls.map(idsOf).map((ids) => ids.length)).toEqual([50, 50, 20])
    })

    it('실패한 묶음만 다음에 곡이 늘어날 때 다시 조회', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        api.get.mockImplementationOnce(() => Promise.reject(new Error('network')))
        const { result, rerender } = renderHook(({ list }) => useRatePreviews(list), { initialProps: { list: songs(60) } })
        await waitFor(() => expect(Object.keys(result.current)).toHaveLength(10))

        api.get.mockClear()
        rerender({ list: songs(61) })
        await waitFor(() => expect(Object.keys(result.current)).toHaveLength(61))
        expect(api.get.mock.calls.map(idsOf).map((ids) => ids.length)).toEqual([50, 1])
    })
})
