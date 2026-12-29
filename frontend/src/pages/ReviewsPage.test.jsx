import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { setMediaMatches } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import { notifyReviewSaved } from '../utils/reviewEvents'
import ReviewsPage from './ReviewsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const LONG_TEXT = '처음 들었을 때는 후렴만 남았는데 열 번쯤 들으니 그 앞의 빈 박자가 들리기 시작했습니다.'
const page = (content = []) => ({ data: { content, totalPages: content.length ? 1 : 0, totalElements: content.length } })

const review = (id, overrides = {}) => ({
    id,
    targetType: 'SONG',
    songId: id,
    songItunesTrackId: 1000 + id,
    songTitle: `곡 ${id}`,
    songArtist: '가수',
    userId: id,
    username: `user${id}`,
    rating: 4,
    comment: `리뷰 본문 ${id}`,
    likeCount: 3,
    commentCount: 1,
    createdAt: '2026-12-01T10:00:00',
    ...overrides,
})

const song = (id) => ({ itunesTrackId: id, title: `인기 곡 ${id}`, artist: '가수', averageRating: 4, reviewCount: 2 })

// 주소별 응답. 리뷰는 정렬마다 따로(trending이 없으면 빈 목록), 나머지는 빈 응답
function respond({ latest = [], trending = [], popular = latest, songs = [], kind = 'RECOMMENDED' }) {
    const orders = { latest, trending, popular }
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/reviews')) return Promise.resolve(page(orders[new URLSearchParams(url.split('?')[1]).get('order')] ?? latest))
        if (url.startsWith('/api/songs/featured')) return Promise.resolve({ data: { kind, songs } })
        return Promise.resolve({ data: [] })
    })
}

const listUrls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/reviews?') && url.includes('size=20'))
const listOf = (name) => within(screen.getByRole('region', { name }))

beforeEach(() => {
    api.get.mockReset()
    api.post.mockReset()
})

describe('ReviewsPage 크게 싣는 한 편', () => {
    it('최근 반응 1위를 크게 싣고 아래 목록에서는 뺌', async () => {
        const top = review(1, { headline: '빈 박자가 전부', comment: LONG_TEXT })
        respond({ trending: [top], latest: [review(2), top] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        expect(await screen.findByRole('heading', { level: 1, name: '리뷰' })).toBeInTheDocument()
        expect(screen.getByRole('heading', { level: 2, name: '빈 박자가 전부' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '리뷰 읽기' })).toHaveAttribute('href', '/reviews/1')
        const list = listOf('최신 리뷰')
        expect(await list.findByText('리뷰 본문 2')).toBeInTheDocument()
        expect(list.queryByText('빈 박자가 전부')).not.toBeInTheDocument()
    })

    it('최근 반응이 없으면 본문이 긴 최신 리뷰를 실음', async () => {
        respond({ latest: [review(1, { comment: '너무 좋아요' }), review(2, { headline: '두 번째 글', comment: LONG_TEXT })] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        expect(await screen.findByRole('heading', { level: 2, name: '두 번째 글' })).toBeInTheDocument()
        expect(listOf('최신 리뷰').getByText('너무 좋아요')).toBeInTheDocument()
    })

    it('짧은 글뿐이면 큰 자리 없이 목록만 보이고 제목은 목록이 맡음', async () => {
        respond({ latest: [review(1, { comment: '너무 좋아요' })] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        expect(await screen.findByRole('heading', { level: 1, name: '최신 리뷰' })).toBeInTheDocument()
        expect(screen.getByText('너무 좋아요')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: '리뷰 읽기' })).not.toBeInTheDocument()
    })

    it('조건을 건 목록은 크게 실은 리뷰도 빼지 않음', async () => {
        const top = review(1, { headline: '빈 박자가 전부', comment: LONG_TEXT })
        respond({ trending: [top], latest: [top] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews?type=SONG' })

        await screen.findByRole('heading', { level: 1, name: '리뷰' })
        expect(await listOf('최신 리뷰').findByText('빈 박자가 전부')).toBeInTheDocument()
    })

    it('크게 실은 리뷰 하나뿐이면 목록 자리에 안내', async () => {
        const only = review(1, { headline: '빈 박자가 전부', comment: LONG_TEXT })
        respond({ latest: [only] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        expect(await screen.findByText('아직 다른 리뷰가 없습니다')).toBeInTheDocument()
    })
})

describe('ReviewsPage 하루에 많이 쓴 사람', () => {
    const more = { date: '2026-12-01', count: 5, afterReviewId: 7, items: [review(6), review(5), review(4)] }
    const by = (id, overrides) => review(id, { userId: 1, username: 'june', ...overrides })

    it('세 번째 글 아래에 나머지를 접고, 펼치면 로그인 없이도 이어 받음', async () => {
        respond({ latest: [by(9), by(8), by(7, { moreReviews: more }), review(3)] })
        const answer = api.get.getMockImplementation()
        api.get.mockImplementation((url) => (url.startsWith('/api/reviews/folded')
            ? Promise.resolve({ data: { items: [{ activityId: 60, type: 'REVIEW', createdAt: '2026-12-01T09:00:00', actor: { id: 1, username: 'june' }, review: by(6) }], nextCursor: null } })
            : answer(url)))

        const { events } = renderWithProviders(<ReviewsPage />, { route: '/reviews' })
        const tile = await screen.findByRole('button', { name: 'june 님의 다른 리뷰 5편' })
        expect(tile.closest('li')).toHaveTextContent('리뷰 본문 7')

        await events.click(tile)

        expect(await screen.findByText('리뷰 본문 6')).toBeInTheDocument()
        expect(api.get.mock.calls.map(([url]) => url)).toContain('/api/reviews/folded?actorId=1&date=2026-12-01&after=7')
    })

    it('묶음이 달린 글을 크게 실으면 묶음은 바로 앞 글 아래로 옮김', async () => {
        const top = by(7, { headline: '크게 실은 글', comment: LONG_TEXT, moreReviews: more })
        respond({ trending: [top], latest: [by(9), by(8), top, review(3)] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        const tile = await screen.findByRole('button', { name: 'june 님의 다른 리뷰 5편' })
        expect(tile.closest('li')).toHaveTextContent('리뷰 본문 8')
        expect(listOf('최신 리뷰').queryByText('크게 실은 글')).not.toBeInTheDocument()
    })
})

describe('ReviewsPage 목록', () => {
    it('기본은 최신순이고 선택지도 최신순부터', async () => {
        respond({ latest: [review(1)] })

        const { events } = renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        expect(await screen.findByText('리뷰 본문 1')).toBeInTheDocument()
        expect(listUrls()[0]).toContain('order=latest')
        await events.click(screen.getByRole('combobox', { name: '정렬 최신순' }))
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            '최신순',
            '요즘 뜨는 순 (최근 7일 반응)',
            '인기순 (전체 기간)',
            '별점 높은 순',
            '별점 낮은 순',
        ])
    })

    it('주소의 order로 제목과 API 정렬을 정함', async () => {
        respond({ latest: [review(1)], popular: [review(2)] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews?order=popular' })

        expect(await screen.findByRole('heading', { level: 1, name: '인기 리뷰' })).toBeInTheDocument()
        expect(await screen.findByText('리뷰 본문 2')).toBeInTheDocument()
        expect(listUrls()[0]).toContain('order=popular')
    })

    it('반응 받은 리뷰가 없으면 이유를 알리고 최신순으로 옮김', async () => {
        respond({ latest: [review(1)] })

        const { events, getLocation } = renderWithProviders(<ReviewsPage />, { route: '/reviews?order=trending' })

        expect(await screen.findByText('최근 7일 동안 반응을 받은 리뷰가 없습니다')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '최신순으로 보기' }))

        // 기본값(최신순)은 주소에서 빠짐
        expect(getLocation().search).toBe('')
        expect(await screen.findByRole('heading', { level: 1, name: '최신 리뷰' })).toBeInTheDocument()
    })
})

describe('ReviewsPage 리뷰 쓰기', () => {
    it('리뷰가 하나도 없으면 첫 리뷰를 권하고 추천 곡을 보임', async () => {
        respond({ songs: [song(1)] })

        renderWithProviders(<ReviewsPage />, { route: '/reviews' })

        expect(await screen.findByText('첫 리뷰를 기다리고 있습니다')).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '리뷰 쓰기' })).toHaveAttribute('href', '/login')
        expect(await screen.findByRole('heading', { level: 2, name: 'Wavespace 추천 곡' })).toBeInTheDocument()
        expect(screen.queryByRole('combobox', { name: '정렬 최신순' })).not.toBeInTheDocument()
    })

    it('넓은 화면은 오른쪽 칸에 리뷰 쓰기와 곡 목록을 두고 좁은 화면은 요청하지 않음', async () => {
        respond({ latest: [review(1)], songs: [song(1)], kind: 'POPULAR' })
        const { unmount } = renderWithProviders(<ReviewsPage />, { route: '/reviews', user: { id: 9, username: 'june' } })
        expect(await screen.findByText('리뷰 본문 1')).toBeInTheDocument()
        expect(api.get.mock.calls.some(([url]) => url.startsWith('/api/songs/featured'))).toBe(false)
        unmount()

        setMediaMatches('(min-width: 1024px)', true)
        renderWithProviders(<ReviewsPage />, { route: '/reviews', user: { id: 9, username: 'june' } })
        const aside = within(await screen.findByRole('complementary', { name: '리뷰 쓰기와 곡 목록' }))
        expect(aside.getByRole('button', { name: '리뷰 쓰기' })).toBeInTheDocument()
        expect(await aside.findByRole('link', { name: '인기 곡 1' })).toHaveAttribute('href', '/songs/1')
        expect(aside.getByRole('link', { name: '인기 곡 모두 보기' })).toHaveAttribute('href', '/rankings?type=SONG&sort=popular')
    })

    it('평가를 저장하면 목록을 다시 받아 방금 쓴 리뷰를 보임', async () => {
        respond({ latest: [review(1)] })
        renderWithProviders(<ReviewsPage />, { route: '/reviews' })
        expect(await screen.findByText('리뷰 본문 1')).toBeInTheDocument()

        respond({ latest: [review(2), review(1)] })
        act(() => notifyReviewSaved())

        await waitFor(() => expect(screen.getByText('리뷰 본문 2')).toBeInTheDocument())
        expect(screen.getByText('리뷰 본문 1')).toBeInTheDocument()
    })
})
