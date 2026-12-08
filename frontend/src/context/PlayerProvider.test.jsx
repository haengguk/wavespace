import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import { PlayerProvider } from './PlayerProvider'
import { usePlayer } from './playerState'

const QUEUE = [
    { id: '101', title: '첫 번째 곡', artist: '가수 A', previewUrl: 'https://example.test/101.m4a', cover: null },
    { id: '102', title: '두 번째 곡', artist: '가수 B', previewUrl: 'https://example.test/102.m4a', cover: null },
]

function PlayerHarness() {
    const player = usePlayer()
    return (
        <div>
            <p data-testid="current">{player.current?.title ?? 'none'}</p>
            <p data-testid="playing">{String(player.playing)}</p>
            <button type="button" onClick={() => player.play(QUEUE, 0)}>play-first</button>
            <button type="button" onClick={() => player.toggle()}>toggle</button>
        </div>
    )
}

const renderPlayer = () => renderWithProviders(
    <PlayerProvider>
        <PlayerHarness />
    </PlayerProvider>,
)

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
        await waitFor(() => expect(screen.queryByRole('region', { name: '미리듣기 플레이어' })).toBeNull())
        expect(document.documentElement.hasAttribute('data-player')).toBe(false)
    })
})
