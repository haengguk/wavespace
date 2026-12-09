import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AlbumDetailPage from './AlbumDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ALBUM = {
    collectionId: 2001,
    itunesArtistId: 55,
    title: 'Parachutes',
    artist: 'Coldplay',
    artworkUrl: 'https://example.test/parachutes.jpg',
    releaseDate: '2000-07-10T00:00:00Z',
    genre: 'Alternative',
    trackCount: 2,
    tracks: [
        { itunesTrackId: 1001, trackNumber: 1, title: 'Don\'t Panic', durationMs: 137000 },
        { itunesTrackId: 1002, trackNumber: 2, title: 'Shiver', durationMs: 299000 },
    ],
}

function mockAlbumApi(overrides = {}) {
    api.get.mockImplementation((url) => {
        if (overrides[url]) return Promise.resolve(overrides[url])
        if (url === '/api/albums/2001') return Promise.resolve({ data: ALBUM })
        if (url === '/api/albums/2001/ratings') {
            return Promise.resolve({ data: { reviewCount: 2, averageRating: 4.5, distribution: [{ rating: 4.5, count: 2 }] } })
        }
        if (url === '/api/albums/2001/status') {
            return Promise.resolve({ data: { listenLater: false, listenCount: 0, myReview: null } })
        }
        if (url.startsWith('/api/albums/2001/reviews')) {
            return Promise.resolve({ data: { content: [], last: true } })
        }
        if (url.includes('/albums?artistId=55')) return Promise.resolve({ data: [] })
        if (url.startsWith('/api/lists/by-item') || url.includes('/lists?')) return Promise.resolve({ data: [] })
        return Promise.resolve({ data: {} })
    })
}

const renderAlbum = (options = {}) => renderWithProviders(<AlbumDetailPage />, {
    route: options.route ?? '/albums/2001',
    path: '/albums/:itunesCollectionId',
    ...options,
})

describe('AlbumDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('홈 탭에서는 전체 리뷰 목록을 불러오지 않고, 리뷰 탭으로 전환할 때 조회', async () => {
        mockAlbumApi()
        const { events } = renderAlbum()

        expect(await screen.findByRole('heading', { name: 'Parachutes' })).toBeInTheDocument()
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/albums/2001/reviews?sort=likeCount'), expect.anything()))
        expect(api.get.mock.calls.some(([url]) => url.includes('sort=createdAt'))).toBe(false)

        await events.click(screen.getByRole('tab', { name: /리뷰/ }))
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/albums/2001/reviews?sort=createdAt'), expect.anything()))
    })

    it('로그인 사용자는 히어로 별 1탭으로 즉시 평점을 기록하고 되돌리기로 취소', async () => {
        mockAlbumApi()
        api.post.mockResolvedValueOnce({ data: { id: 77, rating: 4.5, headline: '', comment: '' } })
        api.delete.mockResolvedValueOnce({})
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4.5점' }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/albums/2001/reviews', {
            rating: 4.5,
            headline: '',
            comment: '',
        }))
        expect(await screen.findByText('4.5점으로 기록했습니다')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/reviews/77'))
        expect(await screen.findByText('별점 기록을 되돌렸습니다')).toBeInTheDocument()
    })

    it('이미 남긴 평점이 있으면 1탭 수정 후 되돌리기로 이전 별점 복구', async () => {
        mockAlbumApi({
            '/api/albums/2001/status': {
                data: {
                    listenLater: false,
                    listenCount: 0,
                    myReview: { id: 55, rating: 3.5, headline: '초기', comment: '초기 메모' },
                },
            },
        })
        api.put.mockResolvedValue({ data: { id: 55, rating: 5, headline: '초기', comment: '초기 메모' } })
        const { events } = renderAlbum({ user: { id: 1, username: 'me' } })

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await waitFor(() => expect(within(ratingGroup).getByRole('radio', { name: '3.5점' })).toBeChecked())

        await events.click(within(ratingGroup).getByRole('radio', { name: '5점' }))
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/55', {
            rating: 5,
            headline: '초기',
            comment: '초기 메모',
        }))
        expect(await screen.findByText('5점으로 수정했습니다')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/reviews/55', {
            rating: 3.5,
            headline: '초기',
            comment: '초기 메모',
        }))
        expect(await screen.findByText('이전 별점으로 되돌렸습니다')).toBeInTheDocument()
    })

    it('비로그인 사용자가 히어로 별을 누르면 로그인 화면으로 이동', async () => {
        mockAlbumApi()
        const { events, getLocation } = renderAlbum()

        const ratingGroup = await screen.findByRole('radiogroup', { name: '바로 별점 남기기' })
        await events.click(within(ratingGroup).getByRole('radio', { name: '4점' }))

        expect(getLocation().pathname).toBe('/login')
        expect(api.post).not.toHaveBeenCalled()
    })
})

describe('AlbumDetailPage 오류·없음 상태', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    const failAlbum = (error) => {
        mockAlbumApi()
        const fallback = api.get.getMockImplementation()
        const state = { fail: true }
        api.get.mockImplementation((url, config) => {
            if (state.fail && url === '/api/albums/2001') return Promise.reject(error)
            return fallback(url, config)
        })
        return state
    }

    it('네트워크 실패에는 다시 시도 블록만 보이고 주소 안내는 섞지 않음', async () => {
        const state = failAlbum(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        const { events } = renderAlbum()

        const heading = await screen.findByRole('heading', { level: 1, name: '앨범 정보를 불러오지 못했습니다' })
        expect(heading.closest('[role="alert"]')).not.toBeNull()
        expect(screen.queryByText(/주소를 확인하거나/)).not.toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '음악 찾기' })).not.toBeInTheDocument()

        state.fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('heading', { level: 1, name: 'Parachutes' })).toBeInTheDocument()
    })

    it('없는 앨범(404)은 주소 안내만 보이고 다시 시도·alert는 쓰지 않음', async () => {
        failAlbum(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        renderAlbum()

        const heading = await screen.findByRole('heading', { level: 1, name: '앨범을 찾을 수 없습니다' })
        expect(heading.closest('[role="alert"]')).toBeNull()
        expect(screen.getByText('주소를 확인하거나 앨범을 다시 검색해 주세요.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
    })
})
