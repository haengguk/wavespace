import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import LandingPage from './LandingPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const TRENDING_URL = '/api/reviews?order=trending&size=3'
const POPULAR_URL = '/api/reviews?size=3&sort=likeCount,desc'
const NEW_RELEASES_URL = '/api/albums/new-releases?sort=hot&type=album&size=6'

const review = (id, comment) => ({
    id,
    targetType: 'SONG',
    songId: id,
    songTitle: `곡 ${id}`,
    songArtist: '가수',
    username: `user${id}`,
    rating: 4,
    comment,
    likeCount: 1,
    commentCount: 0,
    createdAt: '2026-12-01T10:00:00',
})

const release = (id) => ({
    itunesCollectionId: id,
    title: `신보 ${id}`,
    artist: `아티스트 ${id}`,
    imageUrl: `https://example.test/cover-${id}.jpg`,
    releaseDate: '2026-12-01',
    recordType: 'ALBUM',
    ratingCount: 0,
    averageRating: null,
    chartRank: id,
})

// 뜨는 리뷰·인기 리뷰·신보를 지정하고 나머지 목록은 비움. 실패는 거절된 약속으로
function respond({ trending, popular = [], releases = [] }) {
    api.get.mockImplementation((url) => {
        if (url === TRENDING_URL) {
            return trending instanceof Error ? Promise.reject(trending) : Promise.resolve({ data: { content: trending } })
        }
        if (url === POPULAR_URL) return Promise.resolve({ data: { content: popular } })
        if (url === NEW_RELEASES_URL) return Promise.resolve({ data: { items: releases } })
        return Promise.resolve({ data: { content: [] } })
    })
}

const requested = (url) => api.get.mock.calls.some(([called]) => called === url)

describe('LandingPage 첫 칸 리뷰', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('최근 반응이 있으면 요즘 뜨는 리뷰를 보이고 인기 리뷰는 부르지 않음', async () => {
        respond({ trending: [review(1, '지금 뜨는 리뷰')] })

        renderWithProviders(<LandingPage />)

        expect(await screen.findByRole('link', { name: '요즘 뜨는 리뷰 더 보기' })).toHaveAttribute('href', '/reviews?order=trending')
        expect(screen.getAllByText('지금 뜨는 리뷰').length).toBeGreaterThan(0)
        expect(requested(POPULAR_URL)).toBe(false)
    })

    it('최근 반응이 없으면 전체 기간 인기 리뷰와 그 제목으로 대신함', async () => {
        respond({ trending: [], popular: [review(2, '오래 사랑받은 리뷰')] })

        renderWithProviders(<LandingPage />)

        expect(await screen.findByRole('link', { name: '인기 리뷰 더 보기' })).toHaveAttribute('href', '/reviews')
        expect(screen.getAllByText('오래 사랑받은 리뷰').length).toBeGreaterThan(0)
        expect(screen.queryByRole('link', { name: '요즘 뜨는 리뷰 더 보기' })).not.toBeInTheDocument()
    })

    it('뜨는 리뷰를 불러오지 못해도 인기 리뷰로 대신함', async () => {
        respond({ trending: new Error('network'), popular: [review(3, '대신 보이는 리뷰')] })

        renderWithProviders(<LandingPage />)

        expect(await screen.findByRole('link', { name: '인기 리뷰 더 보기' })).toBeInTheDocument()
        expect(screen.getAllByText('대신 보이는 리뷰').length).toBeGreaterThan(0)
    })

    it('둘 다 비면 첫 칸 없이 가운데 정렬 첫 화면', async () => {
        respond({ trending: [], popular: [] })

        renderWithProviders(<LandingPage />)

        expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
        await vi.waitFor(() => expect(requested(POPULAR_URL)).toBe(true))
        expect(screen.queryByRole('link', { name: /리뷰 더 보기$/ })).not.toBeInTheDocument()
    })

    it('리뷰가 비어 있어도 신보가 있으면 첫 화면 오른쪽에 커버 진열대를 세움', async () => {
        respond({ trending: [], popular: [], releases: [release(101), release(102)] })

        renderWithProviders(<LandingPage />)

        expect(await screen.findByRole('region', { name: '새로 나온 앨범 미리보기' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /신보 101/ })).toHaveAttribute('href', '/albums/101')
    })

    it('히어로 검색창의 검색 단추로 곡 검색 페이지로 이동', async () => {
        respond({ trending: [], popular: [] })

        const { events, getLocation } = renderWithProviders(<LandingPage />)
        await events.type(screen.getByRole('searchbox', { name: '곡이나 아티스트 이름' }), 'Radiohead')
        await events.click(screen.getByRole('button', { name: '검색' }))

        expect(getLocation().pathname).toBe('/songs')
        expect(getLocation().search).toBe('?q=Radiohead&type=song')
    })
})
