import { act, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { clearListSnapshots } from '../../hooks/useListSnapshot'
import { renderWithProviders } from '../../test/render'
import FeedReview from '../review/FeedReview'
import { useArtistReviews } from './useArtistReviews'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ME = { id: 1, username: 'june' }
const REVIEWS_URL = '/api/artists/%ED%98%81%EC%98%A4/reviews?artistId=555'
const MINE = { id: 7, userId: 1, username: 'june', rating: 4, headline: '제목', comment: '오래 들은 밴드', likeCount: 0, createdAt: '2026-12-02T10:00:00' }
const serverError = (message) => Object.assign(new Error('HTTP 400'), { response: { status: 400, data: { message } } })

// 훅이 돌려주는 값을 화면 대신 최소한의 단추로 노출
function Harness() {
    const reviews = useArtistReviews('혁오', 555)
    const row = (review) => <FeedReview key={review.id} showSubject={false} {...reviews.reviewProps(review)} />
    return (
        <div>
            <p>내 별점 {reviews.myReview ? reviews.myReview.rating : '없음'}</p>
            <button type="button" onClick={reviews.openDialog}>평가 창 열기</button>
            <button type="button" onClick={() => reviews.handleQuickRate(5)} disabled={reviews.myReviewPending}>바로 5점</button>
            {reviews.quickRatingError && <p role="alert">{reviews.quickRatingError}</p>}
            <section aria-label="고정된 내 리뷰">{reviews.myReview && row(reviews.myReview)}</section>
            <section aria-label="리뷰 목록">{reviews.list.items.map(row)}</section>
            {!reviews.list.last && <button type="button" onClick={reviews.list.loadMore}>이어 받기</button>}
            {reviews.dialogElement}
        </div>
    )
}

// 서버가 들고 있는 내 평가. 저장·삭제 응답 뒤 다시 조회하면 바뀐 값이 나오도록 테스트에서 직접 고침
let stored
const inList = () => within(screen.getByRole('region', { name: '리뷰 목록' }))
const ratingCalls = () => api.get.mock.calls.filter(([url]) => url.includes('/ratings?')).length

const renderHook = async (review, user = ME) => {
    stored = review
    api.get.mockImplementation((url) => Promise.resolve({
        data: url.includes('/ratings?')
            ? { reviewCount: stored ? 1 : 0, averageRating: stored?.rating ?? 0, distribution: [], myReview: stored }
            : { content: stored ? [stored] : [], last: true },
    }))
    const result = renderWithProviders(<Harness />, { route: '/artists/혁오', user })
    await screen.findByText(`내 별점 ${review ? review.rating : '없음'}`)
    await waitFor(() => expect(screen.getByRole('button', { name: '바로 5점' })).toBeEnabled())
    return result
}

const openDialog = async (events) => {
    await events.click(screen.getByRole('button', { name: '평가 창 열기' }))
    return within(await screen.findByRole('dialog'))
}
const save = (events, dialog) => {
    const form = dialog.getByLabelText(/^리뷰/).closest('form')
    return events.click(form.querySelector('button[type="submit"]'))
}

describe('useArtistReviews', () => {
    beforeEach(() => {
        clearListSnapshots()
        api.get.mockReset()
        api.post.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('처음 평가하면 아티스트 주소로 새로 만들고, 창이 닫힌 뒤 내 평가를 다시 받아 보임', async () => {
        const { events } = await renderHook(null)
        api.post.mockImplementation((_url, body) => {
            stored = { ...MINE, ...body }
            return Promise.resolve({ data: stored })
        })

        const dialog = await openDialog(events)
        await events.click(dialog.getByRole('radio', { name: '4.5점' }))
        await events.type(dialog.getByLabelText(/^리뷰/), ' 라이브가 더 좋음 ')
        await save(events, dialog)

        expect(api.post).toHaveBeenCalledExactlyOnceWith(REVIEWS_URL, { rating: 4.5, headline: '', comment: '라이브가 더 좋음' })
        expect(await screen.findByText('내 별점 4.5')).toBeInTheDocument()
        await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
        expect(screen.getByRole('link', { name: '리뷰 보기' })).toHaveAttribute('href', '/reviews/7')
    })

    it('저장에 실패하면 창과 쓴 내용을 둔 채 서버가 준 이유를 알리고 목록은 다시 받지 않음', async () => {
        const { events } = await renderHook(null)
        api.post.mockRejectedValue(serverError('리뷰가 너무 깁니다.'))
        const before = ratingCalls()

        const dialog = await openDialog(events)
        await events.click(dialog.getByRole('radio', { name: '3점' }))
        await events.type(dialog.getByLabelText(/^리뷰/), '지우면 안 되는 글')
        await save(events, dialog)

        expect(await dialog.findByRole('alert')).toHaveTextContent('리뷰가 너무 깁니다.')
        expect(dialog.getByLabelText(/^리뷰/)).toHaveValue('지우면 안 되는 글')
        expect(dialog.getByRole('radio', { name: '3점' })).toBeChecked()
        expect(ratingCalls()).toBe(before)
        expect(screen.getByText('내 별점 없음')).toBeInTheDocument()
    })

    it('이미 남긴 평가는 쓴 글을 채워 열고 새로 만들지 않고 그 평가를 고침', async () => {
        const { events } = await renderHook(MINE)
        api.put.mockImplementation((_url, body) => {
            stored = { ...MINE, ...body }
            return Promise.resolve({ data: stored })
        })

        const dialog = await openDialog(events)
        expect(dialog.getByRole('radio', { name: '4점' })).toBeChecked()
        expect(dialog.getByLabelText(/^리뷰/)).toHaveValue('오래 들은 밴드')
        await events.click(dialog.getByRole('radio', { name: '2.5점' }))
        await save(events, dialog)

        expect(api.put).toHaveBeenCalledExactlyOnceWith('/api/reviews/7', { rating: 2.5, headline: '제목', comment: '오래 들은 밴드' })
        expect(api.post).not.toHaveBeenCalled()
        expect(await screen.findByText('내 별점 2.5')).toBeInTheDocument()
    })

    it('별만 눌러 고칠 때 쓴 글을 지우지 않고, 되돌리기는 이전 별점을 다시 보냄', async () => {
        const { events } = await renderHook(MINE)
        api.put.mockImplementation((_url, body) => {
            stored = { ...MINE, ...body }
            return Promise.resolve({ data: stored })
        })

        await events.click(screen.getByRole('button', { name: '바로 5점' }))
        expect(api.put).toHaveBeenLastCalledWith('/api/reviews/7', { rating: 5, headline: '제목', comment: '오래 들은 밴드' })
        expect(await screen.findByText('내 별점 5')).toBeInTheDocument()

        await events.click(await screen.findByRole('button', { name: '되돌리기' }))
        expect(api.put).toHaveBeenLastCalledWith('/api/reviews/7', { rating: 4, headline: '제목', comment: '오래 들은 밴드' })
        expect(await screen.findByText('내 별점 4')).toBeInTheDocument()
    })

    it('되돌리기에 실패하면 알리고 서버에 남은 별점을 다시 받음', async () => {
        const { events } = await renderHook(MINE)
        api.put.mockImplementationOnce((_url, body) => {
            stored = { ...MINE, ...body }
            return Promise.resolve({ data: stored })
        }).mockRejectedValueOnce(new Error('Network Error'))

        await events.click(screen.getByRole('button', { name: '바로 5점' }))
        await screen.findByText('내 별점 5')
        const before = ratingCalls()
        await events.click(await screen.findByRole('button', { name: '되돌리기' }))

        expect(await screen.findByText('별점을 되돌리지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        await waitFor(() => expect(ratingCalls()).toBe(before + 1))
        expect(screen.getByText('내 별점 5')).toBeInTheDocument()
    })

    it('별만 눌러 저장하지 못하면 이전 별점을 둔 채 알리고 다시 누를 수 있음', async () => {
        const { events } = await renderHook(MINE)
        api.put.mockRejectedValueOnce(new Error('Network Error')).mockResolvedValueOnce({ data: { ...MINE, rating: 5 } })

        await events.click(screen.getByRole('button', { name: '바로 5점' }))
        expect(await screen.findByRole('alert')).toHaveTextContent('별점을 저장하지 못했습니다.')
        expect(screen.getByText('내 별점 4')).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '바로 5점' }))
        await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
        expect(api.put).toHaveBeenCalledTimes(2)
    })

    it('별을 빠르게 두 번 눌러도 평가를 하나만 만듦', async () => {
        const { events } = await renderHook(null)
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))

        await events.dblClick(screen.getByRole('button', { name: '바로 5점' }))
        expect(api.post).toHaveBeenCalledExactlyOnceWith(REVIEWS_URL, { rating: 5, headline: '', comment: '' })

        stored = { ...MINE, rating: 5, headline: '', comment: '' }
        await act(async () => finish({ data: stored }))
        expect(await screen.findByText('내 별점 5')).toBeInTheDocument()
    })

    it('내 평가를 지우면 내 별점이 비고, 실패하면 그대로 두고 그 카드에 알림', async () => {
        const { events } = await renderHook(MINE)
        api.delete.mockRejectedValueOnce(serverError('잠시 지울 수 없습니다.')).mockImplementationOnce(() => {
            stored = null
            return Promise.resolve({})
        })

        const card = within(inList().getByRole('article'))
        await events.click(card.getByRole('button', { name: '리뷰 메뉴' }))
        await events.click(card.getByRole('menuitem', { name: '삭제' }))
        await events.click(card.getByRole('button', { name: '삭제' }))
        expect(await card.findByRole('alert')).toHaveTextContent('잠시 지울 수 없습니다.')
        expect(screen.getByText('내 별점 4')).toBeInTheDocument()

        await events.click(card.getByRole('button', { name: '삭제' }))
        expect(await screen.findByText('내 별점 없음')).toBeInTheDocument()
        expect(api.delete).toHaveBeenCalledTimes(2)
        expect(api.delete).toHaveBeenLastCalledWith('/api/reviews/7')
        await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
    })

    it('관리자가 남의 리뷰를 숨기면 그 줄이 빠지고 별점 집계를 다시 받음', async () => {
        const theirs = { ...MINE, id: 8, userId: 2, username: 'other' }
        let hidden = false
        api.get.mockImplementation((url) => Promise.resolve({
            data: url.includes('/ratings?')
                ? { reviewCount: hidden ? 0 : 1, averageRating: hidden ? 0 : 4, distribution: [], myReview: null }
                : { content: hidden ? [] : [theirs], last: true },
        }))
        api.post.mockImplementation(async () => { hidden = true })
        const { events } = renderWithProviders(<Harness />, { route: '/artists/혁오', user: { id: 9, username: 'wavespace', role: 'ADMIN' } })
        const card = within(await inList().findByRole('article'))
        const before = ratingCalls()

        await events.click(card.getByRole('button', { name: '리뷰 메뉴' }))
        await events.click(card.getByRole('menuitem', { name: '숨기기' }))
        await events.click(screen.getByRole('button', { name: '숨기기' }))

        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/admin/content/hide', { targetType: 'REVIEW', targetId: 8, note: null })
        await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
        expect(ratingCalls()).toBeGreaterThan(before)
    })

    it('맨 앞에 고정된 내 리뷰의 좋아요도 다시 받아 반영하고, 응답을 기다리는 동안 더 눌러도 한 번만 보냄', async () => {
        const { events } = await renderHook(MINE)
        let finish
        api.post.mockReturnValue(new Promise((resolve) => { finish = resolve }))
        const pinned = within(screen.getByRole('region', { name: '고정된 내 리뷰' }))

        await events.tripleClick(pinned.getByRole('button', { name: /^좋아요/ }))
        expect(api.post).toHaveBeenCalledExactlyOnceWith('/api/reviews/7/like')

        stored = { ...MINE, liked: true, likeCount: 1 }
        await act(async () => finish({}))
        await waitFor(() => expect(pinned.getByRole('button', { name: /^좋아요/ })).toHaveAttribute('aria-pressed', 'true'))
    })

    it('더 보기로 펼친 뒤 좋아요는 그 리뷰만 바꾸고, 별점을 고쳐 다시 받아도 읽은 범위와 누른 좋아요를 유지', async () => {
        const { events } = await renderHook(MINE)
        const fallback = api.get.getMockImplementation()
        const others = Array.from({ length: 14 }, (_, i) => ({ ...MINE, id: 100 + i, userId: 50 + i, username: `tester${i}`, comment: `감상 ${i}` }))
        api.get.mockImplementation((url, config) => {
            if (!url.includes('/reviews?')) return fallback(url, config)
            const { page, size } = config.params
            return Promise.resolve({ data: { content: others.slice(page * size, (page + 1) * size), last: (page + 1) * size >= others.length } })
        })
        api.post.mockResolvedValue({})
        api.put.mockResolvedValue({ data: MINE })
        const cards = () => inList().queryAllByRole('article')
        const listCalls = () => api.get.mock.calls.filter(([url]) => url.includes('sort=recent')).length

        // 바꾼 응답으로 첫 페이지를 다시 받은 뒤 펼침
        await events.click(screen.getByRole('button', { name: '바로 5점' }))
        await waitFor(() => expect(cards()).toHaveLength(10))
        await events.click(screen.getByRole('button', { name: '이어 받기' }))
        await waitFor(() => expect(cards()).toHaveLength(14))

        const before = listCalls()
        const like = () => within(cards().at(-1)).getByRole('button', { name: /^좋아요/ })
        await events.click(like())
        expect(like()).toHaveAttribute('aria-pressed', 'true')
        expect(listCalls()).toBe(before)

        await waitFor(() => expect(screen.getByRole('button', { name: '바로 5점' })).toBeEnabled())
        await events.click(screen.getByRole('button', { name: '바로 5점' }))
        await waitFor(() => expect(listCalls()).toBe(before + 2))
        expect(cards()).toHaveLength(14)
        expect(like()).toHaveAttribute('aria-pressed', 'true')
    })

    it('로그인 전에 별을 누르면 저장하지 않고 고른 별점을 들고 로그인 화면으로 감', async () => {
        const { events, getLocation } = await renderHook(null, null)

        await events.click(screen.getByRole('button', { name: '바로 5점' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.resume).toMatchObject({ title: '혁오', rating: 5 })
        expect(api.post).not.toHaveBeenCalled()
    })

    it('고른 별점은 리뷰 탭 목록에만 걸고 홈의 인기 리뷰는 그대로 다섯 개', async () => {
        api.get.mockImplementation((url) => Promise.resolve({
            data: url.includes('/ratings?') ? { reviewCount: 3, averageRating: 4, distribution: [], myReview: null } : { content: [], last: true },
        }))
        function Filtered({ rating }) {
            useArtistReviews('혁오', 555, null, rating)
            return null
        }
        const reviewCalls = () => api.get.mock.calls.filter(([url]) => url.startsWith(REVIEWS_URL)).map(([url, config]) => [url.slice(REVIEWS_URL.length), config.params])
        renderWithProviders(<Filtered rating={4.5} />, { route: '/artists/혁오' })

        await waitFor(() => expect(reviewCalls()).toHaveLength(2))
        expect(reviewCalls()).toEqual(expect.arrayContaining([
            ['&hasText=true&sort=popular', { page: 0, size: 5 }],
            ['&hasText=true&sort=recent&rating=4.5', { page: 0, size: 10 }],
        ]))
    })
})
