import { fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import { REVIEW_SAVED_EVENT } from '../../utils/reviewEvents'
import HomeQuickRate from './HomeQuickRate'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const DAY = 24 * 60 * 60 * 1000
const song = (id, extra) => ({ itunesTrackId: id, title: `곡 ${id}`, artist: `가수 ${id}`, album: '앨범', imageUrl: null, genre: 'K-Pop', releaseYear: 2026, ...extra })
const range = (from, count) => Array.from({ length: count }, (_, index) => song(from + index))
const POPULAR = { state: 'ready', songs: [song(901), song(902)] }
const saved = (songs) => ({ content: songs.map((item) => ({ song: item, inListenLater: false, savedAt: '2026-12-18T10:00:00' })) })

let data
const requested = () => api.get.mock.calls.map(([url]) => url)

function renderRate(props = {}) {
    return renderWithProviders(<HomeQuickRate userId={7} genres={['KPOP']} popular={POPULAR} {...props} />)
}

// '다른 곡'을 눌러 끝까지 넘기며 나온 곡과 근거를 모음
async function walk(events) {
    const seen = []
    for (;;) {
        const name = (await screen.findByRole('radiogroup')).getAttribute('aria-label').replace(' 별점', '')
        seen.push([name, screen.getByText(/담은 곡$|인기 곡$/).textContent])
        const next = screen.queryByRole('button', { name: '다른 곡' })
        if (!next) return seen
        await events.click(next)
    }
}

describe('HomeQuickRate', () => {
    beforeEach(() => {
        localStorage.clear()
        // 빠지는 곡의 사본이 남지 않도록. 모션은 따로 확인
        setReducedMotion(true)
        Object.values(api).forEach((method) => method.mockReset())
        data = { saved: [], reviews: [], picks: range(1, 20), previews: [] }
        api.get.mockImplementation((url) => {
            if (url.startsWith('/api/dig/saved')) return data.saved instanceof Error ? Promise.reject(data.saved) : Promise.resolve({ data: saved(data.saved) })
            if (url === '/api/users/me/reviews') return data.reviews instanceof Error ? Promise.reject(data.reviews) : Promise.resolve({ data: data.reviews })
            if (url.startsWith('/api/songs/popular')) return Promise.resolve({ data: { content: data.picks } })
            if (url.startsWith('/api/music/previews')) return Promise.resolve({ data: data.previews })
            return Promise.reject(new Error(url))
        })
    })

    afterEach(() => { vi.useRealTimers() })

    it('담은 곡이 많아도 3곡까지만 앞에 두고 장르 인기 곡으로 5곡을 채움', async () => {
        data.saved = range(101, 10)
        const { events } = renderRate()

        expect(await walk(events)).toEqual([
            ['곡 101', '디깅에서 담은 곡'],
            ['곡 102', '디깅에서 담은 곡'],
            ['곡 103', '디깅에서 담은 곡'],
            ['곡 1', 'K-Pop 인기 곡'],
            ['곡 2', 'K-Pop 인기 곡'],
        ])
        expect(requested()).toContain('/api/songs/popular?genres=KPOP&size=20&excludeReviewed=true')
        // 마지막 곡에서는 바뀐 링크로 초점이 이어짐
        expect(screen.getByRole('link', { name: '곡 찾기' })).toHaveFocus()
    })

    it('이미 평가한 담은 곡과 위 선반의 곡은 빼고, 담은 곡을 모두 평가했으면 장르 곡만', async () => {
        data.saved = [song(101), song(102)]
        data.reviews = [{ id: 1, songItunesTrackId: 101 }, { id: 2, songItunesTrackId: 102 }]
        data.picks = [song(901), ...range(1, 2)]
        const { events } = renderRate()
        expect((await walk(events)).map(([name]) => name)).toEqual(['곡 1', '곡 2'])
    })

    it('담은 곡이면서 장르 인기 곡이면 담은 곡으로 한 번만 나옴', async () => {
        data.saved = [song(2)]
        data.picks = range(1, 3)
        const { events } = renderRate()
        expect(await walk(events)).toEqual([
            ['곡 2', '디깅에서 담은 곡'],
            ['곡 1', 'K-Pop 인기 곡'],
            ['곡 3', 'K-Pop 인기 곡'],
        ])
    })

    it('담은 곡이 없으면 내 평가 목록을 받지 않음', async () => {
        renderRate()
        await screen.findByRole('radiogroup', { name: '곡 1 별점' })
        expect(requested()).not.toContain('/api/users/me/reviews')
    })

    it('내 평가를 확인하지 못하면 이미 평가했을 수 있는 담은 곡은 권하지 않음', async () => {
        const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
        data.saved = [song(101)]
        data.reviews = new Error('network')
        renderRate()
        expect(await screen.findByRole('radiogroup', { name: '곡 1 별점' })).toBeInTheDocument()
        quiet.mockRestore()
    })

    it('장르 곡이 모자라면 남은 담은 곡으로 채우고, 권할 곡이 없으면 칸을 숨김', async () => {
        data.saved = range(101, 6)
        const { events, unmount } = renderRate({ genres: [] })
        expect((await walk(events)).map(([name]) => name)).toEqual(['곡 101', '곡 102', '곡 103', '곡 104', '곡 105'])
        unmount()

        data.saved = []
        renderRate({ genres: [] })
        await waitFor(() => expect(screen.queryByRole('heading', { name: '한 곡씩 별점 남기기' })).toBeNull())
        expect(requested().filter((url) => url.startsWith('/api/songs/popular'))).toEqual([])
    })

    it('내 장르와 위 선반을 알기 전에는 요청하지 않고 자리만 잡음', () => {
        renderRate({ genres: null })
        expect(screen.getByRole('heading', { name: '한 곡씩 별점 남기기' })).toBeInTheDocument()
        expect(api.get).not.toHaveBeenCalled()
    })

    it('넘긴 곡은 두 주 동안 다시 권하지 않음', async () => {
        data.picks = range(1, 3)
        const first = renderRate()
        await first.events.click(await screen.findByRole('button', { name: '다른 곡' }))
        expect(screen.getByRole('radiogroup', { name: '곡 2 별점' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '다른 곡' })).toHaveFocus()
        first.unmount()

        const second = renderRate()
        expect(await screen.findByRole('radiogroup', { name: '곡 2 별점' })).toBeInTheDocument()
        second.unmount()

        const later = Date.now() + 15 * DAY
        vi.spyOn(Date, 'now').mockReturnValue(later)
        renderRate()
        expect(await screen.findByRole('radiogroup', { name: '곡 1 별점' })).toBeInTheDocument()
        vi.restoreAllMocks()
    })

    it('넘기면 이전 곡은 낭독과 초점에서 빠진 채 왼쪽으로 빠지고, 움직임이 끝나면 사라짐', async () => {
        setReducedMotion(false)
        const { events, container } = renderRate()
        expect((await screen.findByText('곡 1')).closest('.mb-rate-in')).toBeNull()

        await events.click(screen.getByRole('button', { name: '다른 곡' }))

        const leaving = container.querySelector('.mb-rate-out')
        expect(leaving).toHaveTextContent('곡 1')
        expect(leaving).toHaveAttribute('aria-hidden', 'true')
        expect(leaving).toHaveAttribute('inert')
        expect(container.querySelector('.mb-rate-in')).toHaveTextContent('곡 2')
        // React는 환경에 따라 접두사가 붙은 이벤트 이름을 씀
        ;['animationend', 'webkitAnimationEnd'].forEach((type) => fireEvent(leaving, new Event(type, { bubbles: true })))
        expect(container.querySelector('.mb-rate-out')).toBeNull()
    })

    it('별을 누르면 바로 저장해 타임라인에 알리고, 되돌리면 평가를 지움', async () => {
        api.post.mockResolvedValue({ data: { id: 55, rating: 4.5, headline: '', comment: '' } })
        api.delete.mockResolvedValue({})
        const onSaved = vi.fn()
        window.addEventListener(REVIEW_SAVED_EVENT, onSaved)
        const { events } = renderRate()

        await events.click(await screen.findByRole('radio', { name: '4.5점' }))
        expect(await screen.findByText('4.5점으로 평가했습니다.')).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({ itunesTrackId: 1, title: '곡 1', artist: '가수 1', rating: 4.5, headline: '', comment: '' }))
        expect(screen.getByRole('radio', { name: '4.5점' })).toBeChecked()
        expect(screen.getByRole('button', { name: '다음 곡' })).toBeInTheDocument()
        expect(onSaved).toHaveBeenCalledTimes(1)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/55'))
        expect(await screen.findByRole('button', { name: '다른 곡' })).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: '4.5점' })).not.toBeChecked()
        expect(onSaved).toHaveBeenCalledTimes(2)
        window.removeEventListener(REVIEW_SAVED_EVENT, onSaved)
    })

    it('나중에 듣기에 담은 곡을 별로 평가하면 빠졌다고 알리고, 되돌리면 다시 담은 뒤 평가를 지움', async () => {
        api.post.mockResolvedValueOnce({ data: { id: 55, rating: 4, headline: '', comment: '', removedFromListenLater: true } })
        api.put.mockResolvedValueOnce({})
        api.delete.mockResolvedValueOnce({})
        const { events } = renderRate()

        await events.click(await screen.findByRole('radio', { name: '4점' }))
        expect(await screen.findAllByText('4점으로 평가했습니다. 나중에 듣기에서도 뺐습니다.')).not.toHaveLength(0)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/55'))
        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/song/1')
        expect(api.put.mock.invocationCallOrder[0]).toBeLessThan(api.delete.mock.invocationCallOrder[0])
    })

    it('같은 곡의 별점을 다시 고르면 새로 만들지 않고 수정', async () => {
        api.post.mockResolvedValue({ data: { id: 55, rating: 4, headline: '', comment: '' } })
        api.put.mockResolvedValue({ data: { id: 55, rating: 3, headline: '', comment: '' } })
        const { events } = renderRate()

        await events.click(await screen.findByRole('radio', { name: '4점' }))
        await screen.findByRole('button', { name: '다음 곡' })
        await events.click(screen.getByRole('radio', { name: '3점' }))
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/55', { rating: 3, headline: '', comment: '' }))
        expect(api.post).toHaveBeenCalledTimes(1)
    })

    it('저장하지 못하면 별을 되돌리고 이유를 보임', async () => {
        const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
        api.post.mockRejectedValue({ response: { status: 409, data: { message: '이미 이 곡을 평가했습니다.' } } })
        const { events } = renderRate()

        await events.click(await screen.findByRole('radio', { name: '5점' }))
        expect(await screen.findByText('이미 이 곡을 평가했습니다.')).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: '5점' })).not.toBeChecked()
        expect(screen.getByRole('button', { name: '다른 곡' })).toBeInTheDocument()
        quiet.mockRestore()
    })

    it('미리듣기가 있는 곡에만 재생 단추', async () => {
        data.previews = [{ itunesTrackId: 1, previewUrl: 'https://example.test/1.m4a' }]
        const { events } = renderRate()
        expect(await screen.findByRole('button', { name: '곡 1 미리듣기' })).toBeInTheDocument()
        expect(requested()).toContain('/api/music/previews/songs?ids=1,2,3,4,5')
        await events.click(screen.getByRole('button', { name: '다른 곡' }))
        expect(screen.queryByRole('button', { name: /미리듣기/ })).toBeNull()
    })
})
