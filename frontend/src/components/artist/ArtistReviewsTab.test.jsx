import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ArtistReviewsTab from './ArtistReviewsTab'

const SUMMARY = { reviewCount: 1, writtenReviewCount: 0, averageRating: 3.5, distribution: [{ rating: 3.5, count: 1 }] }
// useRatingOnlyPeople이 돌려주는 값
const NOBODY = { items: [], last: true, lead: null, total: 0, withdrawn: 0, loading: false, failed: false, more: 'idle' }
const PERSON = { id: 7, username: '밤편지', avatarPath: null, operator: false, rating: 3.5, ratedAt: '2026-12-01T10:00:00' }
const ONE = { ...NOBODY, items: [PERSON], lead: PERSON, total: 1 }
const REVIEW = { id: 1, rating: 4, headline: '참 좋다', comment: '' }

const renderTab = ({ list, summary = SUMMARY, myReview = null, ratingOnly = NOBODY, ...props } = {}) => renderWithProviders(
    <ArtistReviewsTab
        {...props}
        reviews={{
            summary,
            ratings: { state: 'ready', retry: vi.fn() },
            list: { items: [], loading: false, error: false, last: true, reload: vi.fn(), loadMore: vi.fn(), ...list },
            myReview,
            ratingOnly,
            reviewProps: (review) => ({ review, mine: review.id === myReview?.id, onToggleLike: vi.fn() }),
            sort: 'recent',
            setSort: vi.fn(),
            writeLabel: '평가하기',
            openDialog: vi.fn(),
            reviewCount: summary?.reviewCount ?? 0,
        }}
    />,
)

const sortControl = () => screen.queryByRole('radiogroup', { name: '리뷰 정렬' })

describe('ArtistReviewsTab', () => {
    it('분포 카드는 옆 칸에 같은 분포가 있는 lg부터 숨김', () => {
        renderTab({ list: { items: [REVIEW] } })
        expect(screen.getByRole('heading', { name: '별점 분포' }).closest('.lg\\:hidden')).not.toBeNull()
        expect(sortControl().closest('.lg\\:hidden')).toBeNull()
    })

    it('글 리뷰가 없으면 정렬을 숨기고, 분포의 방향을 말하지 않는 안내만 보임', () => {
        renderTab()
        expect(screen.getByText('아직 글로 남긴 리뷰가 없습니다')).toBeInTheDocument()
        expect(screen.getByText('이 아티스트의 첫 리뷰를 남겨 보세요.')).toBeInTheDocument()
        expect(sortControl()).toBeNull()
    })

    it.each([
        ['다른 사람 리뷰가 있음', { list: { items: [REVIEW] } }],
        ['내 글 리뷰만 있음', { list: { items: [REVIEW] }, myReview: REVIEW }],
        ['불러오는 중', { list: { loading: true } }],
        ['불러오지 못함', { list: { error: true } }],
    ])('%s: 정렬을 그대로 보임', (_, options) => {
        renderTab(options)
        expect(sortControl()).toBeInTheDocument()
        expect(screen.queryByText('아직 글로 남긴 리뷰가 없습니다')).toBeNull()
    })

    it('이어 받기에 실패하면 받은 리뷰 아래 더 보기 자리에서 알리고 이어서 다시 시도', () => {
        const loadMore = vi.fn()
        renderTab({ list: { items: [REVIEW], error: true, last: false, loadMore } })

        const notice = screen.getByText('리뷰를 더 불러오지 못했습니다.')
        expect(screen.getByRole('article').compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        expect(screen.queryByText(/리뷰를 불러오지 못했습니다/)).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(loadMore).toHaveBeenCalledTimes(1)
    })

    it('처음부터 받지 못하면 목록 자리에서 알리고 처음부터 다시 시도', () => {
        const reload = vi.fn()
        renderTab({ list: { error: true, reload } })

        expect(screen.getByText('리뷰를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
        expect(screen.queryByText('리뷰를 더 불러오지 못했습니다.')).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(reload).toHaveBeenCalledTimes(1)
    })

    describe('별점 필터', () => {
        const chip = () => screen.queryByRole('button', { name: '3.5점 필터 해제' })
        const mine = (rating) => ({ id: 9, rating, headline: '내가 쓴 글', comment: '' })

        it('고른 별점의 칩과 별점만 남긴 사람 줄을 보이고, 칩을 누르면 해제', () => {
            const onClearRating = vi.fn()
            renderTab({ list: { items: [REVIEW] }, ratingOnly: ONE, ratingFilter: 3.5, onSelectRating: vi.fn(), onClearRating })

            expect(chip()).toHaveTextContent('3.5점만 보기')
            expect(screen.getByRole('link', { name: '밤편지' }).closest('div')).toHaveTextContent('밤편지님이 별점만 남겼습니다')
            expect(screen.getByRole('button', { name: '3.5점 1명' })).toHaveAttribute('aria-pressed', 'true')
            fireEvent.click(chip())
            expect(onClearRating).toHaveBeenCalledTimes(1)
        })

        it('맨 앞에 고정하는 내 리뷰는 고른 별점과 같을 때만 보임', () => {
            const same = renderTab({ list: { items: [REVIEW] }, myReview: mine(3.5), ratingFilter: 3.5 })
            expect(screen.getByText('내가 쓴 글')).toBeInTheDocument()
            same.unmount()

            renderTab({ list: { items: [REVIEW] }, myReview: mine(4), ratingFilter: 3.5 })
            expect(screen.queryByText('내가 쓴 글')).toBeNull()
            expect(screen.getByText('참 좋다')).toBeInTheDocument()
        })

        it('그 별점의 글 리뷰가 없으면 별점만 남긴 사람을 목록 자리에 바로 보이고 줄은 뺌', () => {
            renderTab({ ratingOnly: ONE, ratingFilter: 3.5 })
            expect(screen.getByRole('heading', { name: '별점만 남긴 사람 1' })).toBeInTheDocument()
            expect(screen.queryByText(/별점만 남겼습니다/)).toBeNull()
            expect(screen.queryByText('3.5점 리뷰가 없습니다')).toBeNull()
        })

        it('그 별점의 글 리뷰도 별점만 남긴 사람도 없으면 첫 리뷰를 권하는 대신 필터 해제를 안내하고 정렬은 그대로', () => {
            const onClearRating = vi.fn()
            renderTab({ ratingFilter: 3.5, onClearRating })

            expect(screen.getByText('3.5점 리뷰가 없습니다')).toBeInTheDocument()
            expect(screen.queryByText('아직 글로 남긴 리뷰가 없습니다')).toBeNull()
            expect(sortControl()).toBeInTheDocument()
            fireEvent.click(screen.getByRole('button', { name: '전체 리뷰 보기' }))
            expect(onClearRating).toHaveBeenCalledTimes(1)
        })
    })
})
