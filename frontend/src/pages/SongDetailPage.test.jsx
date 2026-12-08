import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import SongDetailPage from './SongDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('react-youtube', () => ({ default: () => <div data-testid="youtube-embed" /> }))

const SONG = {
    id: 42,
    itunesTrackId: 1001,
    itunesCollectionId: 2001,
    title: 'Yellow',
    artist: 'Coldplay',
    album: 'Parachutes',
    imageUrl: 'https://example.test/cover.jpg',
    releaseYear: 2000,
    genre: 'Rock',
    durationMs: 269000,
    likeCount: 5,
    catalogStatus: 'ACTIVE',
}

const REVIEWS = [
    {
        id: 11,
        rating: 4.5,
        headline: '명곡',
        comment: '기타 리프가 좋습니다.',
        username: 'listener',
        likeCount: 3,
        likedByCurrentUser: false,
        createdAt: '2026-12-01T10:00:00',
    },
]

function mockSongApi(overrides = {}) {
    api.get.mockImplementation((url) => {
        if (overrides[url]) return Promise.resolve(overrides[url])
        if (url === '/api/songs/itunes/1001') return Promise.resolve({ data: SONG })
        if (url === '/api/songs/42/ratings') {
            return Promise.resolve({ data: { reviewCount: 1, averageRating: 4.5, distribution: [{ rating: 4.5, count: 1 }] } })
        }
        if (url === '/api/songs/42/status') {
            return Promise.resolve({ data: { liked: false, listenLater: false, reviewed: false, myReview: null, listenCount: 0 } })
        }
        if (url.startsWith('/api/reviews?songId=42')) {
            return Promise.resolve({ data: { content: REVIEWS } })
        }
        if (url.startsWith('/api/music/youtube-video')) {
            return Promise.resolve({ data: { videoId: 'yKNxeF4KMsY' } })
        }
        if (url === '/api/albums/2001') {
            return Promise.resolve({ data: { collectionId: 2001, title: 'Parachutes', artist: 'Coldplay', tracks: [] } })
        }
        if (url.startsWith('/api/lists/by-item') || url.includes('/lists?')) return Promise.resolve({ data: [] })
        if (url.startsWith('/api/posts')) return Promise.resolve({ data: { content: [] } })
        return Promise.resolve({ data: {} })
    })
}

const renderSong = (options = {}) => renderWithProviders(<SongDetailPage />, {
    route: options.route ?? '/songs/1001',
    path: '/songs/:itunesTrackId',
    ...options,
})

describe('SongDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('location.state.track이 DB 곡으로 교체되어도 아티스트·곡명이 같으면 YouTube 조회는 한 번만 호출', async () => {
        mockSongApi()
        renderSong({
            route: {
                pathname: '/songs/1001',
                state: { track: { trackId: 1001, trackName: 'Yellow', artistName: 'Coldplay' } },
            },
        })

        expect(await screen.findByRole('heading', { name: 'Yellow' })).toBeInTheDocument()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/songs/42/ratings'))

        const ytCalls = api.get.mock.calls.filter(([url]) => url.startsWith('/api/music/youtube-video'))
        expect(ytCalls).toHaveLength(1)
    })

    it('로그인 사용자는 히어로 별 1탭으로 즉시 평점을 남기고 되돌리기로 취소', async () => {
        mockSongApi()
        api.post.mockResolvedValueOnce({ data: { id: 88, rating: 4, headline: '', comment: '' } })
        api.delete.mockResolvedValueOnce({})
        const { events } = renderSong({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/reviews', expect.objectContaining({
            itunesTrackId: 1001,
            rating: 4,
        })))
        expect(await screen.findByText('4점으로 기록했습니다')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/88'))
        expect(await screen.findByText('별점 기록을 되돌렸습니다')).toBeInTheDocument()
    })

    it('리뷰 탭에서 인기순으로 바꾸면 sort=likes로 리뷰를 다시 조회', async () => {
        mockSongApi()
        const { events } = renderSong()

        await screen.findByRole('heading', { name: 'Yellow' })
        await events.click(screen.getByRole('tab', { name: /리뷰/ }))
        await events.click(screen.getByRole('tab', { name: '인기순' }))

        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/reviews?songId=42&sort=likes'))
    })

    it('비로그인 사용자가 히어로 별을 누르면 로그인 화면으로 이동', async () => {
        mockSongApi()
        const { events, getLocation } = renderSong()

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '3.5점' }))

        expect(getLocation().pathname).toBe('/login')
        expect(api.post).not.toHaveBeenCalled()
    })
})
