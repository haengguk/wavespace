import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ReviewDetailPage from './ReviewDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const AUTHOR = { id: 7, username: 'june_notes' }
const REVIEW = {
    id: 5,
    rating: 4,
    headline: null,
    comment: '끝까지 듣게 되는 앨범',
    likeCount: 0,
    liked: false,
    commentCount: 0,
    createdAt: '2026-12-01T10:00:00',
    author: { id: AUTHOR.id, username: AUTHOR.username, avatarPath: null },
    target: {
        type: 'ALBUM',
        itunesId: 1097861387,
        title: 'OK Computer',
        artist: 'Radiohead',
        releaseYear: 1997,
        reviewCount: 3,
        averageRating: 4.2,
    },
}

const renderPage = () => renderWithProviders(<ReviewDetailPage />, {
    route: '/reviews/5',
    path: '/reviews/:reviewId',
    user: AUTHOR,
})

describe('ReviewDetailPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve({
            data: url === '/api/reviews/5' ? REVIEW : { content: [], last: true, totalElements: 0 },
        }))
    })

    it('좁은 화면에서 위에 보이는 대상 카드를 읽는 순서에서도 리뷰보다 앞에 둠', async () => {
        renderPage()

        const heading = await screen.findByRole('heading', { level: 1, name: /님의 리뷰/ })
        const target = screen.getByRole('region', { name: '리뷰한 앨범' })
        expect(target.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('앨범 리뷰를 고칠 때 본문 안내 문구는 앨범 기준', async () => {
        const { events } = renderPage()

        await events.click(await screen.findByRole('button', { name: '수정' }))

        expect(screen.getByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 앨범에 대한 생각을 남겨 주세요.')
    })
})
