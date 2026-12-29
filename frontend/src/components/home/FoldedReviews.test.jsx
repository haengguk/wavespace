import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { clearListSnapshots } from '../../hooks/useListSnapshot'
import { renderWithProviders } from '../../test/render'
import ActivityStream from './ActivityStream'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const idlePlayer = { current: null, playing: false, play: vi.fn(), toggle: vi.fn(), isCurrent: () => false }
const actor = { id: 6, username: '지인', avatarPath: null, operator: false }
const review = (id) => ({
    id, targetType: 'SONG', rating: 4.5, headline: null, comment: `리뷰 본문 ${id}`, likeCount: 0, commentCount: 0, liked: false,
    song: { itunesTrackId: id, title: `곡 ${id}`, artist: '가수', imageUrl: null },
})
const item = (id, rest) => ({ activityId: 1000 + id, type: 'REVIEW', createdAt: '2026-12-30T10:00:00', actor, review: review(id), ...rest })
const third = (count = 36) => item(50, {
    moreReviews: { date: '2026-12-30', count, afterReviewId: 50, items: [review(49), review(48), review(47)] },
})
const URL = '/api/reviews/folded?actorId=6&date=2026-12-30&after=50'
const page = (ids, nextCursor = null) => ({ data: { items: ids.map((id) => item(id)), nextCursor } })
const foldedCalls = () => api.get.mock.calls.filter(([url]) => url.startsWith('/api/reviews/folded'))

const render = (items, options) => renderWithProviders(
    <PlayerContext.Provider value={idlePlayer}>
        <ActivityStream list={{ items, hasMore: false }} label="전체 활동" />
    </PlayerContext.Provider>,
    options,
)
const toggle = () => screen.getByRole('button', { name: /님의 다른 리뷰/ })
const panel = () => within(document.getElementById(toggle().getAttribute('aria-controls')))

// 접은 글 목록의 차례대로의 응답. 미리듣기 등 다른 주소는 빈 응답
const answerFolded = (...responses) => api.get.mockImplementation((url) => {
    if (!url.startsWith('/api/reviews/folded')) return Promise.resolve({ data: [] })
    const next = responses.length > 1 ? responses.shift() : responses[0]
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next)
})

describe('하루에 많이 쓴 글 리뷰 접기', () => {
    beforeEach(() => {
        clearListSnapshots()
        Object.values(api).forEach((method) => method.mockReset())
        answerFolded(page([49]))
    })

    it('세 번째 글 바로 아래에 나머지를 한 줄로 접고, 펼치기 전에는 받지 않음', () => {
        render([item(52), item(51), third(), item(30, { actor: { ...actor, id: 7, username: '다른이' } })])

        expect(screen.getAllByRole('article')).toHaveLength(4)
        expect(toggle()).toHaveAccessibleName('지인 님의 다른 리뷰 36편')
        expect(toggle()).toHaveAttribute('aria-expanded', 'false')
        expect(toggle().querySelectorAll('.mb-fan-item')).toHaveLength(3)
        expect(toggle().closest('li')).toHaveTextContent('리뷰 본문 50')
        expect(foldedCalls()).toHaveLength(0)
    })

    it('펼치면 나머지를 이름 없이 이어 받고 더 볼 수 있음', async () => {
        answerFolded(page([49, 48], 1048), page([47]))
        const { events } = render([third(3)])

        await events.click(toggle())
        expect(await panel().findByText('리뷰 본문 48')).toBeInTheDocument()
        expect(foldedCalls()[0]).toEqual([URL, expect.objectContaining({ params: { size: 10 } })])
        expect(panel().queryByRole('link', { name: /지인/ })).toBeNull()

        await events.click(panel().getByRole('button', { name: '리뷰 더 보기' }))
        expect(await panel().findByText('리뷰 본문 47')).toBeInTheDocument()
        expect(foldedCalls()[1]).toEqual([URL, expect.objectContaining({ params: { cursor: 1048, size: 10 } })])
        expect(panel().queryByRole('button', { name: '리뷰 더 보기' })).toBeNull()
    })

    it('받지 못하면 그 자리에서 다시 시도', async () => {
        answerFolded(new Error('끊김'), page([49]))
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const { events } = render([third()])

        await events.click(toggle())
        expect(await screen.findByText('나머지 리뷰를 불러오지 못했습니다.')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await panel().findByText('리뷰 본문 49')).toBeInTheDocument()
    })

    it('묶음이 달린 글을 지우면 그 글만 접히고 묶음은 남음', async () => {
        api.delete.mockResolvedValue({})
        const closed = []
        const animate = vi.fn(function animate() {
            closed.push(this)
            return { finished: Promise.resolve() }
        })
        const original = Element.prototype.animate
        Element.prototype.animate = animate
        try {
            const { events } = render([third()], { user: { id: 6, username: '지인' } })
            await events.click(screen.getByRole('button', { name: '리뷰 메뉴' }))
            await events.click(screen.getByRole('menuitem', { name: '삭제' }))
            await events.click(screen.getByRole('button', { name: '삭제' }))

            await waitFor(() => expect(screen.queryByText('리뷰 본문 50')).toBeNull())
            expect(toggle()).toBeInTheDocument()
            expect(closed.some((node) => node.contains(toggle()))).toBe(false)
            expect(closed).toHaveLength(1)
        } finally {
            Element.prototype.animate = original
        }
    })
})
