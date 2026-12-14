import { Profiler } from 'react'
import { act, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import { PlayerProvider } from './PlayerProvider'
import { usePlayer, usePlayerProgress } from './playerState'
import { SESSION_CLEARED_EVENT } from '../utils/authChannel'

const QUEUE = [
    { id: '101', title: '첫 번째 곡', artist: '가수 A', previewUrl: 'https://example.test/101.m4a', cover: null },
    { id: '102', title: '두 번째 곡', artist: '가수 B', previewUrl: 'https://example.test/102.m4a', cover: null },
]

// 재생 위치가 바뀔 때 재생 위치를 구독하지 않은 컴포넌트가 다시 그려지는지 세는 용도
const harnessRender = vi.fn()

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
        </div>
    )
}

function ProgressProbe() {
    const progress = usePlayerProgress()
    return <p data-testid="progress">{`${progress.id ?? 'none'} ${progress.current}/${progress.duration}`}</p>
}

const renderPlayer = () => renderWithProviders(
    <PlayerProvider>
        <Profiler id="harness" onRender={harnessRender}>
            <PlayerHarness />
        </Profiler>
        <ProgressProbe />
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
    it('세션을 비웠다는 알림을 받으면 앞 사용자가 틀던 미리듣기를 멈추고 플레이어를 닫음', async () => {
        const { events } = renderPlayer()

        await events.click(screen.getByRole('button', { name: 'play-first' }))
        expect(screen.getByTestId('playing')).toHaveTextContent('true')

        act(() => { window.dispatchEvent(new Event(SESSION_CLEARED_EVENT)) })

        expect(pauseSpy).toHaveBeenCalled()
        await waitFor(() => expect(screen.getByTestId('current')).toHaveTextContent('none'))
    })
})
