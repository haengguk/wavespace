import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import RatingHistoryPage from './RatingHistoryPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const thisYear = new Date().getFullYear()
const REVIEWS = [
    {
        id: 11, targetType: 'ALBUM', rating: 4.5, comment: '좋음', createdAt: `${thisYear}-12-04T10:00:00`,
        itunesCollectionId: 5, albumTitle: 'OK Computer', albumArtist: 'Radiohead', albumImageUrl: null,
    },
    {
        id: 12, targetType: 'ARTIST', rating: 5, comment: '', createdAt: '2024-11-30T10:00:00',
        artistName: 'Frank Ocean', itunesArtistId: 9, artistImage: null,
    },
]

// 목록 스냅숏이 주소별로 남으므로 테스트마다 다른 회원 번호 사용
function mockApi(userId, content = REVIEWS) {
    api.get.mockImplementation((url) => {
        if (url === `/api/users/${userId}`) return Promise.resolve({ data: { id: userId, username: 'needy' } })
        if (url.startsWith(`/api/users/${userId}/reviews`)) return Promise.resolve({ data: { content, last: true } })
        return Promise.reject(new Error(`unexpected ${url}`))
    })
}

const renderHistory = (userId, search = '') =>
    renderWithProviders(<RatingHistoryPage />, { route: `/users/${userId}/history${search}`, path: '/users/:userId/history' })

describe('RatingHistoryPage', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('날짜 칸·대상·별점이 든 행을 보이고 행은 리뷰로 연결', async () => {
        mockApi(7)
        renderHistory(7)

        expect(await screen.findByRole('heading', { name: 'needy의 평가 기록' })).toBeInTheDocument()
        const rows = await screen.findAllByRole('link', { name: /점 평가/ })
        expect(rows).toHaveLength(2)
        expect(rows[0]).toHaveAccessibleName('앨범 OK Computer, 4.5점 평가, 리뷰 있음')
        expect(rows[0]).toHaveAttribute('href', '/reviews/11')
        expect(within(rows[0]).getByText('12월')).toBeInTheDocument()
        // 올해가 아닌 기록은 연도를 붙여 표기
        expect(within(rows[1]).getByText('24.11')).toBeInTheDocument()
        expect(rows[1]).toHaveAccessibleName('아티스트 Frank Ocean, 5점 평가')
        expect(api.get).toHaveBeenCalledWith('/api/users/7/reviews?sort=createdAt%2Cdesc', expect.objectContaining({ params: { page: 0, size: 20 } }))
    })

    it('주소의 정렬·종류를 그대로 요청에 싣고, 결과가 없으면 조건 안내', async () => {
        mockApi(8, [])
        renderHistory(8, '?sort=high&type=ALBUM')

        expect(await screen.findByText('조건에 맞는 평가가 없습니다')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/8/reviews?sort=ratingHalf%2Cdesc&type=ALBUM', expect.anything())
        expect(screen.getByRole('combobox', { name: '정렬 별점 높은순' })).toBeInTheDocument()
        expect(screen.getByRole('combobox', { name: '종류 앨범' })).toBeInTheDocument()
    })

    it('모르는 값은 기본값으로 돌리고 평가가 없으면 빈 상태', async () => {
        mockApi(9, [])
        renderHistory(9, '?sort=weird&type=VIDEO')

        expect(await screen.findByText('아직 평가가 없습니다')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/9/reviews?sort=createdAt%2Cdesc', expect.anything())
    })
})
