import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FALLBACK_LIGHT, parseHex } from '../utils/coverTone'
import useCoverTone, { loadCoverTone } from './useCoverTone'

const images = []

class FakeImage {
    constructor() {
        images.push(this)
    }
}

const yellowPixels = () => {
    const [r, g, b] = parseHex('#fdc903')
    const data = new Uint8ClampedArray(32 * 32 * 4)
    for (let i = 0; i < data.length; i += 4) data.set([r, g, b, 255], i)
    return data
}

const cover = (name) => `https://is1-ssl.mzstatic.com/image/thumb/Music/v4/${name}.jpg/100x100bb.jpg`

beforeEach(() => {
    images.length = 0
    sessionStorage.clear()
    vi.stubGlobal('Image', FakeImage)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: () => {},
        getImageData: () => ({ data: yellowPixels() }),
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
})

describe('useCoverTone', () => {
    it('다른 출처 읽기를 허용하지 않는 주소는 이미지를 받지 않고 바로 연회색', () => {
        const { result } = renderHook(() => useCoverTone('https://media.wavespace.site/lists/1.webp'))
        expect(result.current).toEqual({ tone: FALLBACK_LIGHT, ready: true })
        expect(images).toHaveLength(0)
    })

    it('64px 이미지를 익명 요청으로 받아 색을 정하고, 그 전에는 연회색', async () => {
        const { result } = renderHook(() => useCoverTone(cover('first')))
        expect(result.current).toEqual({ tone: FALLBACK_LIGHT, ready: false })
        expect(images).toHaveLength(1)
        expect(images[0].crossOrigin).toBe('anonymous')
        expect(images[0].src).toBe(cover('first').replace('100x100bb.jpg', '64x64bb.jpg'))

        act(() => images[0].onload())

        await waitFor(() => expect(result.current.ready).toBe(true))
        expect(result.current.tone.cover).toBe('#bc9a39')
    })

    it('한 번 계산한 커버는 다음 표시에서 첫 그림부터 그 색', async () => {
        const first = renderHook(() => useCoverTone(cover('again')))
        act(() => images[0].onload())
        await waitFor(() => expect(first.result.current.ready).toBe(true))

        const second = renderHook(() => useCoverTone(cover('again')))
        expect(second.result.current.ready).toBe(true)
        expect(second.result.current.tone.cover).toBe('#bc9a39')
        expect(images).toHaveLength(1)
    })

    it('같은 주소를 동시에 요청해도 이미지는 한 번만 받음', () => {
        loadCoverTone(cover('shared'))
        loadCoverTone(cover('shared'))
        expect(images).toHaveLength(1)
    })

    it('이미지 오류는 연회색', async () => {
        const { result } = renderHook(() => useCoverTone(cover('broken')))
        act(() => images[0].onerror())
        await waitFor(() => expect(result.current.ready).toBe(true))
        expect(result.current.tone).toBe(FALLBACK_LIGHT)
    })

    it('2초가 지나도 오지 않으면 연회색으로 정하고, 늦게 온 색은 다음 표시에 씀', async () => {
        vi.useFakeTimers()
        const { result } = renderHook(() => useCoverTone(cover('slow')))
        await act(async () => { vi.advanceTimersByTime(2000) })
        expect(result.current).toEqual({ tone: FALLBACK_LIGHT, ready: true })

        act(() => images[0].onload())
        vi.useRealTimers()
        const later = renderHook(() => useCoverTone(cover('slow')))
        expect(later.result.current.tone.cover).toBe('#bc9a39')
    })
})
