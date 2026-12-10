import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IDLE_PROGRESS, PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import { loadPreview, prefetchPreview, previewTargetOf } from '../../utils/reviewPreview'
import PreviewButton from './PreviewButton'

// 대상은 실제 previewTargetOf로 만들고 조회만 대체. 호출처와 다른 형태의 대상으로 통과하는 일 방지
vi.mock('../../utils/reviewPreview', async (importOriginal) => ({
    ...(await importOriginal()),
    cachedPreview: vi.fn(() => undefined),
    loadPreview: vi.fn(),
    prefetchPreview: vi.fn(),
}))

const TARGET = previewTargetOf({ songItunesTrackId: 10 })

function createPlayer(overrides = {}) {
    return {
        current: null,
        playing: false,
        error: '',
        play: vi.fn(),
        toggle: vi.fn(),
        seek: vi.fn(),
        close: vi.fn(),
        stopHidden: vi.fn(),
        isCurrent: () => false,
        subscribeProgress: () => () => {},
        getProgress: () => IDLE_PROGRESS,
        ...overrides,
    }
}

describe('PreviewButton', () => {
    beforeEach(() => {
        loadPreview.mockReset()
        prefetchPreview.mockReset()
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    const renderOnTouch = () => {
        vi.useFakeTimers()
        vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
            matches: query === '(pointer: coarse)',
            media: query,
            addEventListener: () => {},
            removeEventListener: () => {},
        }))
        const callbacks = []
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback) { callbacks.push(callback) }
            observe() {}
            disconnect() {}
        })
        const request = { promise: new Promise(() => {}), cancel: vi.fn() }
        prefetchPreview.mockReturnValue(request)
        renderWithProviders(
            <PlayerContext.Provider value={createPlayer()}>
                <PreviewButton target={TARGET} title="테스트 곡" />
            </PlayerContext.Provider>,
        )
        return { callbacks, request }
    }

    it('터치 기기에서는 화면에 잠시 머문 단추를 동시 요청 수가 제한된 대기열로 미리 조회', () => {
        const { callbacks } = renderOnTouch()

        act(() => callbacks[0]([{ isIntersecting: true }]))
        act(() => { vi.advanceTimersByTime(299) })
        expect(prefetchPreview).not.toHaveBeenCalled()
        act(() => { vi.advanceTimersByTime(1) })
        expect(prefetchPreview).toHaveBeenCalledWith(TARGET)
        expect(loadPreview).not.toHaveBeenCalled()
    })

    it('미리 조회 차례를 기다리는 중에 화면을 벗어나면 대기열에서 뺌', () => {
        const { callbacks, request } = renderOnTouch()

        act(() => callbacks[0]([{ isIntersecting: true }]))
        act(() => { vi.advanceTimersByTime(300) })
        act(() => callbacks[0]([{ isIntersecting: false }]))

        expect(request.cancel).toHaveBeenCalled()
    })

    it('미리듣기 조회 실패 시 사용자에게 토스트로 알림', async () => {
        loadPreview.mockRejectedValue(new Error('network error'))
        const player = createPlayer()
        renderWithProviders(
            <PlayerContext.Provider value={player}>
                <PreviewButton target={TARGET} title="테스트 곡" />
            </PlayerContext.Provider>,
        )

        // 터치 환경처럼 호버 프리페치 없이 바로 탭
        fireEvent.click(screen.getByRole('button', { name: '테스트 곡 미리듣기' }))

        expect(loadPreview).toHaveBeenCalledWith({ key: 'SONG:10', url: '/api/music/previews/songs/10' })
        expect(await screen.findByText('미리듣기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(player.play).not.toHaveBeenCalled()
    })

    it('비동기 조회 뒤 재생은 자동재생 차단 시 일시정지 허용 옵션과 안내 토스트를 전달', async () => {
        const track = { id: '10', title: '테스트 곡', artist: '가수', previewUrl: 'https://example.test/10.m4a' }
        loadPreview.mockResolvedValue(track)
        const player = createPlayer({
            play: vi.fn((queue, idx, options) => {
                options?.onBlocked?.()
            }),
        })
        renderWithProviders(
            <PlayerContext.Provider value={player}>
                <PreviewButton target={TARGET} title="테스트 곡" />
            </PlayerContext.Provider>,
        )

        fireEvent.click(screen.getByRole('button', { name: '테스트 곡 미리듣기' }))

        await waitFor(() => expect(player.play).toHaveBeenCalledWith([track], 0, expect.objectContaining({
            allowPausedOnBlock: true,
            onBlocked: expect.any(Function),
        })))
        expect(await screen.findByText('플레이어의 재생 버튼을 눌러 미리듣기를 시작해 주세요.')).toBeInTheDocument()
    })

    it('재생 상태는 이름(미리듣기↔일시정지)으로만 알리고 눌림 상태는 겹쳐 쓰지 않음', async () => {
        const track = { id: '10', title: '테스트 곡', artist: '가수', previewUrl: 'https://example.test/10.m4a' }
        loadPreview.mockResolvedValue(track)
        const player = createPlayer({ playing: true, isCurrent: (id) => id === '10' })
        renderWithProviders(
            <PlayerContext.Provider value={player}>
                <PreviewButton target={TARGET} title="테스트 곡" />
            </PlayerContext.Provider>,
        )

        const idle = screen.getByRole('button', { name: '테스트 곡 미리듣기' })
        expect(idle).not.toHaveAttribute('aria-pressed')

        fireEvent.click(idle)

        const playing = await screen.findByRole('button', { name: '테스트 곡 미리듣기 일시정지' })
        expect(playing).not.toHaveAttribute('aria-pressed')
    })
})
