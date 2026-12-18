import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ReviewRows from './ReviewRows'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const review = (id, props) => ({
    id, targetType: 'SONG', songItunesTrackId: 1001, songTitle: 'Yellow', songArtist: 'Coldplay',
    userId: id, username: `listener${id}`, rating: 4, headline: '', comment: `감상 ${id}`, createdAt: '2026-12-02T10:00:00', ...props,
})

const renderRows = (props) => renderWithProviders(
    <ReviewRows reviewProps={(item) => ({ review: item, mine: item.id === 9, onToggleLike: vi.fn() })} {...props} />,
)

describe('ReviewRows', () => {
    it('내 리뷰를 맨 앞에 두고 표시하며, 이미 화면에 있는 곡은 줄마다 되풀이하지 않음', () => {
        renderRows({ myReview: review(9, { username: 'me' }), reviews: [review(1), review(2)] })

        const rows = screen.getAllByRole('listitem')
        expect(rows.map((row) => within(row).getByRole('link', { name: /^(me|listener)/ }).textContent)).toEqual(['me', 'listener1', 'listener2'])
        expect(within(rows[0]).getByText('내 리뷰')).toBeInTheDocument()
        expect(screen.getAllByText('내 리뷰')).toHaveLength(1)
        expect(screen.queryByText('Yellow')).toBeNull()
        expect(screen.queryByRole('button', { name: /미리듣기/ })).toBeNull()
    })

    it('작성자 → 별점 → 제목 → 본문 순서이고, 제목이 없으면 별점이 리뷰 상세 링크', () => {
        renderRows({ reviews: [review(1, { headline: '밤에 듣는 곡' }), review(2)] })

        const [titled, untitled] = screen.getAllByRole('article').map((row) => within(row))
        const order = [titled.getByRole('link', { name: 'listener1' }), titled.getByRole('img', { name: '5점 만점에 4점' }), titled.getByRole('link', { name: '밤에 듣는 곡' }), titled.getByText('감상 1')]
        order.slice(1).forEach((node, index) => {
            expect(order[index].compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
        })
        expect(untitled.getByRole('link', { name: '리뷰 보기, 5점 만점에 4점' })).toHaveAttribute('href', '/reviews/2')
    })

    it('리뷰가 없으면 빈 목록을 남기지 않고, 불러오는 동안만 자리를 채움', () => {
        const { container, unmount } = renderRows({ reviews: [] })
        expect(screen.queryByRole('list')).toBeNull()
        expect(container.querySelector('[aria-busy="true"]')).toBeNull()
        unmount()

        const loading = renderRows({ reviews: [], loading: true })
        expect(loading.container.querySelector('[aria-busy="true"]')).not.toBeNull()
    })
})
