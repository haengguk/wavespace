import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const player = { props: null }
vi.mock('react-youtube', () => ({
    default: (props) => {
        player.props = props
        return <div data-testid="youtube-embed" />
    },
}))

// 스크립트 실패를 모듈이 기억하므로 테스트마다 새로 불러옴
const renderVideo = async (props) => {
    vi.resetModules()
    const { default: SongVideo } = await import('./SongVideo')
    return render(<SongVideo videoId="abc123" title="Yellow" {...props} />)
}

describe('SongVideo', () => {
    beforeEach(() => { player.props = null })
    afterEach(() => { vi.useRealTimers() })

    it('누르기 전에는 썸네일만 받고, 누르면 플레이어를 불러와 준비되면 재생', async () => {
        const { container } = await renderVideo()
        expect(container.querySelector('img')).toHaveAttribute('src', 'https://i.ytimg.com/vi/abc123/hqdefault.jpg')
        // 넓은 화면에서 본문 폭을 다 차지해 첫 화면을 넘기지 않도록 폭 제한
        expect(container.firstElementChild).toHaveClass('max-w-3xl')
        expect(screen.queryByTestId('youtube-embed')).toBeNull()

        await userEvent.setup().click(screen.getByRole('button', { name: 'Yellow 영상 재생' }))
        expect(await screen.findByTestId('youtube-embed')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Yellow 영상 불러오는 중' })).toHaveFocus()

        const playVideo = vi.fn()
        const iframe = document.createElement('iframe')
        container.firstElementChild.append(iframe)
        act(() => player.props.onReady({ target: { playVideo, getIframe: () => iframe } }))
        expect(playVideo).toHaveBeenCalledTimes(1)
        expect(iframe).toHaveFocus()
        expect(screen.queryByRole('button')).toBeNull()
    })

    it('시작 시각이 있으면 그 시각부터 재생', async () => {
        await renderVideo({ start: 92 })
        await userEvent.setup().click(screen.getByRole('button', { name: 'Yellow 영상 재생' }))
        await screen.findByTestId('youtube-embed')

        expect(player.props.opts.playerVars).toMatchObject({ autoplay: 1, start: 92 })
    })

    it('미리듣기와는 나중에 튼 쪽만 소리가 남', async () => {
        vi.resetModules()
        const { default: SongVideo } = await import('./SongVideo')
        const { PlayerContext } = await import('../../context/playerState')
        const toggle = vi.fn()
        const tree = (playing) => (
            <PlayerContext.Provider value={{ playing, toggle }}><SongVideo videoId="abc123" title="Yellow" /></PlayerContext.Provider>
        )
        const { rerender } = render(tree(true))
        await userEvent.setup().click(screen.getByRole('button', { name: 'Yellow 영상 재생' }))
        await screen.findByTestId('youtube-embed')

        const pauseVideo = vi.fn()
        act(() => player.props.onPlay({ target: { pauseVideo } }))
        expect(toggle).toHaveBeenCalledTimes(1)
        expect(pauseVideo).not.toHaveBeenCalled()

        rerender(tree(false))
        rerender(tree(true))
        expect(pauseVideo).toHaveBeenCalledTimes(1)
    })

    it('다른 영상을 틀면 먼저 틀어 둔 영상은 멈춤', async () => {
        vi.resetModules()
        const { default: SongVideo } = await import('./SongVideo')
        render(<><SongVideo videoId="abc123" title="Yellow" /><SongVideo videoId="def456" title="Clocks" /></>)
        const events = userEvent.setup()
        const first = { pauseVideo: vi.fn() }
        const second = { pauseVideo: vi.fn() }

        await events.click(screen.getByRole('button', { name: 'Yellow 영상 재생' }))
        await screen.findByTestId('youtube-embed')
        act(() => player.props.onPlay({ target: first }))
        await events.click(screen.getByRole('button', { name: 'Clocks 영상 재생' }))
        await vi.waitFor(() => expect(player.props.videoId).toBe('def456'))
        act(() => player.props.onPlay({ target: second }))

        expect(first.pauseVideo).toHaveBeenCalledTimes(1)
        expect(second.pauseVideo).not.toHaveBeenCalled()
    })

    it('썸네일이 오지 않아도 재생 단추는 그대로', async () => {
        const { container } = await renderVideo()
        fireEvent.error(container.querySelector('img'))

        expect(container.querySelector('img')).toBeNull()
        expect(screen.getByRole('button', { name: 'Yellow 영상 재생' })).toBeEnabled()
    })

    it('재생할 수 없는 영상이면 안내와 새 창 링크를 보이고 초점을 링크로 옮김', async () => {
        await renderVideo()
        await userEvent.setup().click(screen.getByRole('button', { name: 'Yellow 영상 재생' }))
        await screen.findByTestId('youtube-embed')
        act(() => player.props.onError({ data: 150 }))

        expect(screen.getByRole('alert')).toHaveTextContent('영상을 불러오지 못했습니다.')
        const link = screen.getByRole('link', { name: /YouTube에서 보기/ })
        expect(link).toHaveAttribute('href', 'https://www.youtube.com/watch?v=abc123')
        expect(link).toHaveAttribute('target', '_blank')
        expect(link).toHaveFocus()
        expect(screen.queryByTestId('youtube-embed')).toBeNull()
    })

    it('오류 신호 없이 멈추면 정한 시간 뒤 안내로 바꿈', async () => {
        await renderVideo()
        vi.useFakeTimers()
        fireEvent.click(screen.getByRole('button', { name: 'Yellow 영상 재생' }))
        act(() => vi.advanceTimersByTime(14000))
        expect(screen.queryByRole('alert')).toBeNull()
        act(() => vi.advanceTimersByTime(1000))
        expect(screen.getByRole('alert')).toHaveTextContent('영상을 불러오지 못했습니다.')
    })
})
