import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import LinkedVideo from './LinkedVideo'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const URL = '/api/music/youtube-video?term=Coldplay%20Yellow%20official%20audio'

let observers = []

class FakeObserver {
    constructor(callback) {
        this.callback = callback
        this.observe = vi.fn()
        this.disconnect = vi.fn()
        observers.push(this)
    }
}

// 곡 화면처럼 찾은 영상을 바깥에서 들고 있고, 리뷰 화면으로 바꾸면 이 자리는 사라짐
function Page({ shown = true }) {
    const [videoId, setVideoId] = useState(null)
    return shown && <LinkedVideo artist="Coldplay" title="Yellow" videoId={videoId} onFound={setVideoId} />
}

const comeNear = () => act(async () => observers.at(-1).callback([{ isIntersecting: true }]))

describe('LinkedVideo', () => {
    beforeEach(() => {
        observers = []
        api.get.mockReset()
        vi.stubGlobal('IntersectionObserver', FakeObserver)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('화면에 가까워지기 전에는 검색하지 않고, 가까워지면 한 번 찾아 표시', async () => {
        api.get.mockResolvedValue({ data: { videoId: 'abc123' } })
        render(<Page />)

        expect(api.get).not.toHaveBeenCalled()
        expect(screen.queryByRole('heading', { name: '연결된 영상' })).toBeNull()

        await comeNear()

        expect(api.get).toHaveBeenCalledTimes(1)
        expect(api.get).toHaveBeenCalledWith(URL, expect.objectContaining({ background: true }))
        expect(screen.getByRole('heading', { name: '연결된 영상' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Yellow 영상 재생' })).toBeInTheDocument()
    })

    it('리뷰 화면을 다녀와도 찾아 둔 영상을 다시 검색하지 않고 바로 표시', async () => {
        api.get.mockResolvedValue({ data: { videoId: 'abc123' } })
        const { rerender } = render(<Page />)
        await comeNear()

        rerender(<Page shown={false} />)
        expect(screen.queryByRole('heading', { name: '연결된 영상' })).toBeNull()
        rerender(<Page />)

        expect(screen.getByRole('heading', { name: '연결된 영상' })).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('영상을 찾지 못하면 제목 없이 비워 둠', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        api.get.mockRejectedValue(new Error('404'))
        render(<Page />)

        await comeNear()

        expect(api.get).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('heading', { name: '연결된 영상' })).toBeNull()
    })

    it('찾는 중에 화면을 떠나면 조회 취소', async () => {
        api.get.mockReturnValue(new Promise(() => {}))
        const { unmount } = render(<Page />)
        await comeNear()
        const { signal } = api.get.mock.calls[0][1]

        expect(signal.aborted).toBe(false)
        unmount()
        expect(signal.aborted).toBe(true)
    })
})
