import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ReviewsPage from './ReviewsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const page = (content = []) => ({ data: { content, totalPages: content.length ? 1 : 0, totalElements: content.length } })

const review = (id) => ({
    id,
    targetType: 'SONG',
    songId: id,
    songTitle: `곡 ${id}`,
    songArtist: '가수',
    username: `user${id}`,
    rating: 4,
    comment: `리뷰 본문 ${id}`,
    likeCount: 3,
    commentCount: 1,
    createdAt: '2026-12-01T10:00:00',
})

// 주소별 응답. 리뷰 목록은 reviews, 장르 목록은 빈 배열
function respond(reviews) {
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/genres')) return Promise.resolve({ data: [] })
        return Promise.resolve(page(reviews))
    })
}

const requestedReviewUrls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/reviews'))

describe('ReviewsPage 요즘 뜨는 순', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('주소의 order=trending으로 제목과 API 정렬을 정함', async () => {
        respond([review(1)])

        renderWithProviders(<ReviewsPage />, { route: '/reviews?order=trending' })

        expect(await screen.findByRole('heading', { level: 1, name: '요즘 뜨는 리뷰' })).toBeInTheDocument()
        expect(await screen.findByText('리뷰 본문 1')).toBeInTheDocument()
        expect(requestedReviewUrls()[0]).toContain('order=trending')
    })

    it('정렬 선택지는 핵심 5종으로 정리되고 기본값은 인기순', async () => {
        respond([review(1)])

        const { events } = renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        // 기본 정렬은 그대로 인기순
        expect(await screen.findByRole('heading', { level: 1, name: '인기 리뷰' })).toBeInTheDocument()
        // 좁은 화면용 선택 상자를 열어 선택지 순서 확인
        await events.click(screen.getByRole('combobox', { name: '정렬 인기순' }))
        const labels = screen.getAllByRole('option').map((option) => option.textContent)
        expect(labels).toEqual([
            '요즘 뜨는 순 (최근 7일 반응)',
            '인기순 (전체 기간)',
            '최신순',
            '별점 높은 순',
            '별점 낮은 순',
        ])
    })

    it('반응 받은 리뷰가 없으면 이유를 알리고 인기순으로 옮김', async () => {
        respond([])

        const { events, getLocation } = renderWithProviders(<ReviewsPage />, { route: '/reviews?order=trending' })

        expect(await screen.findByText('최근 7일 동안 반응을 받은 리뷰가 없습니다')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '인기순으로 보기' }))

        // 기본값(인기순)은 주소에서 빠짐
        expect(getLocation().search).toBe('')
        expect(await screen.findByRole('heading', { level: 1, name: '인기 리뷰' })).toBeInTheDocument()
    })
})
