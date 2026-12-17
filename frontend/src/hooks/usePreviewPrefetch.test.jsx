import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PlayerContext } from '../context/playerState'
import usePreviewPrefetch from './usePreviewPrefetch'

const NEXT = 'https://example.test/102.m4a'

function createPlayer() {
    const listeners = new Set()
    const state = { progress: { id: null, current: 0, duration: 0 }, loaded: false }
    return {
        value: {
            subscribeProgress: (listener) => {
                listeners.add(listener)
                return () => listeners.delete(listener)
            },
            getProgress: () => state.progress,
            isFullyLoaded: () => state.loaded,
        },
        update: (progress, loaded) => {
            state.progress = progress
            state.loaded = loaded
            listeners.forEach((listener) => listener())
        },
        listeners,
    }
}

const setup = (initialProps = { id: '101', url: NEXT }) => {
    const player = createPlayer()
    const view = renderHook(({ id, url }) => usePreviewPrefetch(id, url), {
        initialProps,
        wrapper: ({ children }) => <PlayerContext.Provider value={player.value}>{children}</PlayerContext.Provider>,
    })
    return { ...view, player }
}

describe('usePreviewPrefetch', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ blob: () => Promise.resolve() })))
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        delete navigator.connection
    })

    it('지금 곡이 재생되기 시작하고 끝까지 받은 뒤에만, 다음 곡 하나를 한 번 받음', () => {
        const { player } = setup()
        expect(fetch).not.toHaveBeenCalled()

        player.update({ id: '101', current: 0, duration: 30 }, true)
        player.update({ id: '100', current: 4, duration: 30 }, true)
        player.update({ id: '101', current: 0.5, duration: 30 }, false)
        expect(fetch).not.toHaveBeenCalled()

        player.update({ id: '101', current: 1, duration: 30 }, true)
        player.update({ id: '101', current: 2, duration: 30 }, true)
        expect(fetch).toHaveBeenCalledOnce()
        expect(fetch).toHaveBeenCalledWith(NEXT, expect.objectContaining({ mode: 'no-cors' }))
    })

    it('데이터 절약 모드이거나 다음 곡이 없으면 받지 않음', () => {
        Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true })
        setup().player.update({ id: '101', current: 1, duration: 30 }, true)
        delete navigator.connection
        setup({ id: '101', url: undefined }).player.update({ id: '101', current: 1, duration: 30 }, true)
        expect(fetch).not.toHaveBeenCalled()
    })

    it('곡이 바뀌거나 화면을 떠나면 받던 것을 중단하고 더 듣지 않음', () => {
        const { player, rerender, unmount } = setup()
        player.update({ id: '101', current: 1, duration: 30 }, true)
        const first = fetch.mock.calls[0][1].signal
        expect(first.aborted).toBe(false)

        rerender({ id: '102', url: 'https://example.test/103.m4a' })
        expect(first.aborted).toBe(true)

        player.update({ id: '102', current: 1, duration: 30 }, true)
        const second = fetch.mock.calls[1][1].signal
        unmount()
        expect(second.aborted).toBe(true)
        expect(player.listeners.size).toBe(0)
    })
})
