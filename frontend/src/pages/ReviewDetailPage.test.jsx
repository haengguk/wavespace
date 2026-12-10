import { screen, waitFor } from '@testing-library/react'
import { Link, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import RouteFocus from '../components/layout/RouteFocus'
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

describe('ReviewDetailPage 오류·없음 상태', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    // 첫 화면에서 링크로 리뷰 상세에 들어가 경로 이동 초점 처리를 거침
    const renderFromLink = () => renderWithProviders(
        <>
            <RouteFocus />
            <main id="main">
                <Routes>
                    <Route path="/" element={<Link to="/reviews/5">리뷰로 이동</Link>} />
                    <Route path="/reviews/:reviewId" element={<ReviewDetailPage />} />
                </Routes>
            </main>
        </>,
    )

    it('불러오기 실패는 h1 오류 제목으로 초점을 옮기고 alert로 알리며, 다시 시도로 리뷰를 보임', async () => {
        let fail = true
        api.get.mockImplementation((url) => {
            if (fail) return Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
            return Promise.resolve({ data: url === '/api/reviews/5' ? REVIEW : { content: [], last: true, totalElements: 0 } })
        })
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '리뷰로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '리뷰를 불러오지 못했습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).not.toBeNull()
        // 상태 제목 외에 숨은 h1을 따로 두지 않음
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

        fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(await screen.findByRole('heading', { level: 1, name: /님의 리뷰/ })).toBeInTheDocument()
    })

    it('없는 리뷰(404)는 h1 안내 제목으로 초점을 옮기고 alert는 쓰지 않음', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '리뷰로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '리뷰를 찾을 수 없습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).toBeNull()
    })
})
