import { Profiler } from 'react'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import { PlayerProvider } from './PlayerProvider'
import { usePlayer, usePlayerBuffering, usePlayerProgress } from './playerState'
import { SESSION_CLEARED_EVENT } from '../utils/authChannel'

const QUEUE = [
    { id: '101', title: '첫 번째 곡', artist: '가수 A', previewUrl: 'https://example.test/101.m4a', cover: null },
    { id: '102', title: '두 번째 곡', artist: '가수 B', previewUrl: 'https://example.test/102.m4a', cover: null },
]

// 재생 위치가 바뀔 때 재생 위치를 구독하지 않은 컴포넌트가 다시 그려지는지 세는 용도
const harnessRender = vi.fn()
const loadedCheck = vi.fn()

function PlayerHarness() {
    const player = usePlayer()
    return (
        <div>
            <p data-testid="current">{player.current?.title ?? 'none'}</p>
            <p data-testid="playing">{String(player.playing)}</p>
            <p data-testid="error">{player.error || 'none'}</p>
            <button type="button" onClick={() => player.play(QUEUE, 0)}>play-first</button>
            <button type="button" onClick={() => player.play([QUEUE[1]], 0, { hideBar: true })}>play-hidden</button>
            <button type="button" onClick={() => player.toggle()}>toggle</button>
            <button type="button" onClick={() => player.seek(12)}>seek-12</button>
            <button type="button" onClick={() => player.stopHidden()}>stop-hidden</button>
            <button type="button" onClick={() => loadedCheck(player.isFullyLoaded())}>check-loaded</button>
        </div>
    )
}

function ProgressProbe() {
    const progress = usePlayerProgress()
    return <p data-testid="progress">{`${progress.id ?? 'none'} ${progress.current}/${progress.duration}`}</p>
}

function BufferingProbe() {
    return <p data-testid="buffering">{String(usePlayerBuffering())}</p>
}

const renderPlayer = () => renderWithProviders(
    <PlayerProvider>
        <Profiler id="harness" onRender={harnessRender}>
            <PlayerHarness />
        </Profiler>
        <ProgressProbe />
        <BufferingProbe />
    </PlayerProvider>,
)

const fire = (type) => act(() => {
    document.querySelector('audio').dispatchEvent(new Event(type))
})

describe('PlayerProvider', () => {
    let playSpy
    let pauseSpy
    let loadSpy

    // 플레이어 바는 지연 로딩이라 첫 변환이 대기 시간을 넘기지 않도록 미리 불러 둠
    beforeAll(async () => {
        await import('../components/player/PlayerBar')
    })

    beforeEach(() => {
        playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function playMock() {
            Object.defineProperty(this, 'paused', { value: false, configurable: true })
            this.dispatchEvent(new Event('play'))
            return Promise.resolve()
        })
        pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function pauseMock() {
            Object.defineProperty(this, 'paused', { value: true, configurable: true })
            this.dispatchEvent(new Event('pause'))
        })
        loadSpy = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    })

    afterEach(() => {
        playSpy.mockRestore()
        pauseSpy.mockRestore()
        loadSpy.mockRestore()
        document.documentElement.removeAttribute('data-player')
    })

    it('재생 전에는 플레이어 바를 띄우지 않고, 재생 시작 시 data-player 속성과 곡 정보를 표시', async () => {
        const { events } = renderPlayer()

        expect(document.documentElement.hasAttribute('data-player')).toBe(false)
        expect(screen.queryByRole('region', { name: '미리듣기 플레이어' })).toBeNull()

        await events.click(screen.getByRole('button', { name: 'play-first' }))

        const bar = await screen.findByRole('region', { name: '미리듣기 플레이어' })
        expect(bar).toBeInTheDocument()
        expect(document.documentElement.hasAttribute('data-player')).toBe(true)
        expect(screen.getByTestId('current')).toHaveTextContent('첫 번째 곡')
        expect(screen.getByTestId('playing')).toHaveTextContent('true')
        expect(document.querySelector('audio').src).toBe('https://example.test/101.m4a')
    })

    it('다음 곡·이전 곡·반복 재생과 닫기 동작을 처리', async () => {
        const { events } = renderPlayer()

        await events.click(screen.getByRole('button', { name: 'play-first' }))
        await screen.findByRole('region', { name: '미리듣기 플레이어' })

        // 다음 곡 이동
        await events.click(screen.getAllByRole('button', { name: '다음 곡' })[0])
        expect(screen.getByTestId('current')).toHaveTextContent('두 번째 곡')
        expect(document.querySelector('audio').src).toBe('https://example.test/102.m4a')

        // 재생 3초 초과 시 이전 곡 버튼은 현재 곡을 처음부터 다시 재생
        const audio = document.querySelector('audio')
        audio.currentTime = 10
        await events.click(screen.getByRole('button', { name: '이전 곡' }))
        expect(screen.getByTestId('current')).toHaveTextContent('두 번째 곡')
        expect(audio.currentTime).toBe(0)

        // 3초 이내면 이전 곡으로 이동
        await events.click(screen.getByRole('button', { name: '이전 곡' }))
        expect(screen.getByTestId('current')).toHaveTextContent('첫 번째 곡')

        // 반복 재생을 켜면 마지막 곡에서 다음 곡을 누를 때 첫 곡으로 순환
        await events.click(screen.getByRole('button', { name: '반복' }))
        await events.click(screen.getAllByRole('button', { name: '다음 곡' })[0])
        expect(screen.getByTestId('current')).toHaveTextContent('두 번째 곡')
        await events.click(screen.getAllByRole('button', { name: '다음 곡' })[0])
        expect(screen.getByTestId('current')).toHaveTextContent('첫 번째 곡')

        // 일시정지 토글 후 닫기
        await events.click(screen.getByRole('button', { name: 'toggle' }))
        expect(screen.getByTestId('playing')).toHaveTextContent('false')

        await events.click(screen.getAllByRole('button', { name: '미리듣기 닫기' })[0])
        // data-player는 바가 빠진 커밋 뒤의 effect에서 지워져 한 박자 늦을 수 있어 같은 대기 안에서 확인
        await waitFor(() => {
            expect(screen.queryByRole('region', { name: '미리듣기 플레이어' })).toBeNull()
            expect(document.documentElement.hasAttribute('data-player')).toBe(false)
        })
    })

    it('하단 바를 숨긴 재생은 같은 오디오로 재생하되 바와 data-player 표시를 띄우지 않고, 일반 재생이 오면 바를 다시 띄움', async () => {
        const { events } = renderPlayer()

        await events.click(screen.getByRole('button', { name: 'play-hidden' }))

        expect(screen.getByTestId('current')).toHaveTextContent('두 번째 곡')
        expect(screen.getByTestId('playing')).toHaveTextContent('true')
        expect(document.querySelector('audio').src).toBe('https://example.test/102.m4a')
        expect(document.documentElement.hasAttribute('data-player')).toBe(false)
        expect(screen.queryByRole('region', { name: '미리듣기 플레이어' })).toBeNull()

        await events.click(screen.getByRole('button', { name: 'play-first' }))

        expect(await screen.findByRole('region', { name: '미리듣기 플레이어' })).toBeInTheDocument()
        expect(document.documentElement.hasAttribute('data-player')).toBe(true)
    })

    it('하단 바를 숨긴 재생은 반복 설정을 따르지 않고 곡이 끝나면 멈춤', async () => {
        const { events } = renderPlayer()
        await events.click(screen.getByRole('button', { name: 'play-first' }))
        await events.click(await screen.findByRole('button', { name: '반복' }))

        await events.click(screen.getByRole('button', { name: 'play-hidden' }))
        const calls = playSpy.mock.calls.length
        fire('ended')

        expect(playSpy.mock.calls.length).toBe(calls)
        expect(screen.getByTestId('current')).toHaveTextContent('두 번째 곡')
    })

    it('stopHidden은 하단 바를 숨긴 재생만 정지하고 다른 곳에서 시작한 재생은 그대로 둠', async () => {
        const { events } = renderPlayer()

        await events.click(screen.getByRole('button', { name: 'play-first' }))
        await screen.findByRole('region', { name: '미리듣기 플레이어' })
        await events.click(screen.getByRole('button', { name: 'stop-hidden' }))
        expect(screen.getByTestId('current')).toHaveTextContent('첫 번째 곡')
        expect(screen.getByTestId('playing')).toHaveTextContent('true')

        await events.click(screen.getByRole('button', { name: 'play-hidden' }))
        await events.click(screen.getByRole('button', { name: 'stop-hidden' }))
        await waitFor(() => expect(screen.getByTestId('current')).toHaveTextContent('none'))
        expect(screen.getByTestId('playing')).toHaveTextContent('false')
        expect(document.querySelector('audio').hasAttribute('src')).toBe(false)
        expect(document.documentElement.hasAttribute('data-player')).toBe(false)
    })

    it('하단 바를 숨긴 재생이 자동재생 차단을 받으면 오류 대신 일시정지로 두고, 일반 재생은 오류를 알림', async () => {
        playSpy.mockImplementation(() => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })))
        const { events } = renderPlayer()

        await events.click(screen.getByRole('button', { name: 'play-hidden' }))
        await waitFor(() => expect(playSpy).toHaveBeenCalled())
        expect(screen.getByTestId('playing')).toHaveTextContent('false')
        expect(screen.getByTestId('error')).toHaveTextContent('none')

        await events.click(screen.getByRole('button', { name: 'play-first' }))
        await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('미리듣기를 재생하지 못했습니다.'))
    })

    it('재생 위치는 구독한 컴포넌트에만 전달되고 seek로 옮길 수 있음', async () => {
        const { events } = renderPlayer()
        await events.click(screen.getByRole('button', { name: 'play-hidden' }))
        const audio = document.querySelector('audio')
        Object.defineProperty(audio, 'duration', { value: 30, configurable: true })
        fire('loadedmetadata')
        expect(screen.getByTestId('progress')).toHaveTextContent('102 0/30')

        const rendersBefore = harnessRender.mock.calls.length
        audio.currentTime = 7
        fire('timeupdate')

        expect(screen.getByTestId('progress')).toHaveTextContent('102 7/30')
        expect(harnessRender.mock.calls.length).toBe(rendersBefore)

        await events.click(screen.getByRole('button', { name: 'seek-12' }))
        expect(audio.currentTime).toBe(12)
        fire('seeked')
        expect(screen.getByTestId('progress')).toHaveTextContent('102 12/30')
    })
    it('받은 구간이 곡 끝에 닿아야 지금 곡을 다 받은 것으로 봄', async () => {
        const { events } = renderPlayer()
        await events.click(screen.getByRole('button', { name: 'play-hidden' }))
        const audio = document.querySelector('audio')
        Object.defineProperty(audio, 'duration', { value: 30, configurable: true })

        for (const [end, loaded] of [[0, false], [12, false], [29.9, true]]) {
            Object.defineProperty(audio, 'buffered', { value: { length: end ? 1 : 0, end: () => end }, configurable: true })
            await events.click(screen.getByRole('button', { name: 'check-loaded' }))
            expect(loadedCheck).toHaveBeenLastCalledWith(loaded)
        }
    })

    it('세션을 비웠다는 알림을 받으면 앞 사용자가 틀던 미리듣기를 멈추고 플레이어를 닫음', async () => {
        const { events } = renderPlayer()

        await events.click(screen.getByRole('button', { name: 'play-first' }))
        expect(screen.getByTestId('playing')).toHaveTextContent('true')

        act(() => { window.dispatchEvent(new Event(SESSION_CLEARED_EVENT)) })

        expect(pauseSpy).toHaveBeenCalled()
        await waitFor(() => expect(screen.getByTestId('current')).toHaveTextContent('none'))
    })

    describe('소리를 기다리는 동안', () => {
        const SLOW = '불러오는 중입니다'
        const press = (name) => fireEvent.click(screen.getByRole('button', { name }))
        const pass = (ms) => act(() => { vi.advanceTimersByTime(ms) })
        const buffering = () => screen.getByTestId('buffering').textContent
        const setReady = (value) => Object.defineProperty(document.querySelector('audio'), 'readyState', { value, configurable: true })

        beforeEach(() => {
            vi.useFakeTimers()
        })

        afterEach(() => {
            vi.useRealTimers()
        })

        // 지연 로딩된 막대가 붙을 때까지 마이크로태스크를 흘려보냄
        const startWaiting = async () => {
            renderPlayer()
            press('play-first')
            await act(async () => { await Promise.resolve() })
            fire('waiting')
        }

        it('0.3초 안에 소리가 나오면 표시하지 않고, 길어지면 표시한 뒤 소리가 나오는 즉시 거둠', async () => {
            await startWaiting()
            pass(250)
            fire('playing')
            pass(5000)
            expect(buffering()).toBe('false')

            fire('waiting')
            const rendersBefore = harnessRender.mock.calls.length
            pass(300)
            expect(buffering()).toBe('true')
            expect(document.documentElement).toHaveAttribute('data-player-buffering')
            // 재생 상태 값은 그대로라 컨텍스트만 쓰는 화면은 다시 그리지 않음
            expect(screen.getByTestId('playing')).toHaveTextContent('true')
            expect(harnessRender.mock.calls.length).toBe(rendersBefore)

            fire('playing')
            expect(buffering()).toBe('false')
            expect(document.documentElement).not.toHaveAttribute('data-player-buffering')
        })

        it('3초를 넘기면 막대가 문구로 알리고, 소리가 나오면 아티스트로 돌아옴', async () => {
            await startWaiting()
            const status = within(screen.getByRole('region', { name: '미리듣기 플레이어' })).getByRole('status')
            pass(2900)
            expect(status).toBeEmptyDOMElement()
            expect(screen.getAllByText('가수 A')).toHaveLength(2)

            pass(200)
            expect(status).toHaveTextContent(SLOW)
            expect(screen.queryByText('가수 A')).toBeNull()

            fire('canplay')
            expect(status).toBeEmptyDOMElement()
            expect(screen.getAllByText('가수 A')).toHaveLength(2)
        })

        it('stalled는 이어서 낼 소리가 없을 때만 기다림으로 봄', async () => {
            renderPlayer()
            press('play-hidden')
            setReady(4)
            fire('stalled')
            pass(1000)
            expect(buffering()).toBe('false')

            setReady(1)
            fire('stalled')
            pass(1000)
            expect(buffering()).toBe('true')
        })

        it.each([
            ['일시정지', () => press('toggle')],
            ['곡 바꾸기', () => press('play-hidden')],
            ['오류', () => fire('error')],
            ['곡 끝', () => fire('ended')],
            ['다음 곡', () => fireEvent.click(screen.getAllByRole('button', { name: '다음 곡' })[0])],
            ['닫기', () => fireEvent.click(screen.getAllByRole('button', { name: '미리듣기 닫기' })[0])],
        ])('%s 뒤에는 기다리는 표시와 예약이 남지 않음', async (_, leave) => {
            await startWaiting()
            pass(3100)
            expect(buffering()).toBe('true')

            leave()
            expect(buffering()).toBe('false')
            pass(5000)
            expect(buffering()).toBe('false')
            expect(screen.queryByText(SLOW)).toBeNull()
        })

        it('다시 튼 곡을 소리가 오기 전에 멈춰도 오류로 알리지 않음', async () => {
            await startWaiting()
            press('toggle')
            playSpy.mockImplementationOnce(function playMock() {
                Object.defineProperty(this, 'paused', { value: false, configurable: true })
                this.dispatchEvent(new Event('play'))
                return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
            })
            press('toggle')
            press('toggle')
            await act(async () => { await Promise.resolve() })

            expect(screen.getByTestId('playing')).toHaveTextContent('false')
            expect(screen.getByTestId('error')).toHaveTextContent('none')
        })

        it('이전 곡과 반복으로 다시 시작한 곡도 처음부터 다시 셈', async () => {
            await startWaiting()
            fireEvent.click(screen.getAllByRole('button', { name: '다음 곡' })[0])
            fireEvent.click(screen.getByRole('button', { name: '반복' }))
            fire('waiting')
            pass(400)
            expect(buffering()).toBe('true')

            fireEvent.click(screen.getByRole('button', { name: '이전 곡' }))
            expect(screen.getByTestId('current')).toHaveTextContent('첫 번째 곡')
            expect(buffering()).toBe('false')
            fireEvent.click(screen.getAllByRole('button', { name: '다음 곡' })[0])
            fire('waiting')
            pass(400)
            expect(buffering()).toBe('true')

            // 마지막 곡이 끝나면 반복으로 첫 곡부터
            fire('ended')
            expect(screen.getByTestId('current')).toHaveTextContent('첫 번째 곡')
            expect(buffering()).toBe('false')
            fire('waiting')
            pass(200)
            expect(buffering()).toBe('false')
            pass(200)
            expect(buffering()).toBe('true')
        })
    })
})
