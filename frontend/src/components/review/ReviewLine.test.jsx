import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { reviewAsFeedItem } from '../../utils/reviewFeedItem'
import FeedItem from '../home/FeedItem'
import ReviewLine from './ReviewLine'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const review = {
    id: 7,
    targetType: 'ALBUM',
    itunesCollectionId: 55,
    albumTitle: '밤의 앨범',
    albumArtist: '가수',
    userId: 3,
    username: 'june',
    rating: 4.5,
    headline: '',
    comment: '기타 톤이 다 했다.',
    likeCount: 2,
    commentCount: 1,
    createdAt: '2026-12-01T10:00:00',
}

const renderLine = (options) => renderWithProviders(<FeedItem as={ReviewLine} item={reviewAsFeedItem(review)} />, { route: '/reviews', ...options })

describe('ReviewLine', () => {
    beforeEach(() => {
        Object.values(api).forEach((method) => method.mockReset())
    })

    it('글과 앨범·작성자·별점이 각자의 화면으로 이어짐', () => {
        renderLine()

        expect(screen.getByRole('link', { name: '기타 톤이 다 했다.' })).toHaveAttribute('href', '/reviews/7')
        expect(screen.getByRole('link', { name: '밤의 앨범' })).toHaveAttribute('href', '/albums/55')
        expect(screen.getByRole('link', { name: '댓글 1개 보기' })).toHaveAttribute('href', '/reviews/7#comments')
        expect(screen.getByRole('img', { name: '5점 만점에 4.5점' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '리뷰 메뉴' })).not.toBeInTheDocument()
    })

    it('한 사람의 묶음 안에서는 작성자를 빼고 나머지는 그대로', () => {
        renderWithProviders(<FeedItem as={ReviewLine} item={reviewAsFeedItem(review)} showAuthor={false} />, { route: '/reviews' })

        expect(screen.queryByRole('link', { name: /june/ })).not.toBeInTheDocument()
        expect(screen.getByRole('link', { name: '기타 톤이 다 했다.' })).toHaveAttribute('href', '/reviews/7')
        expect(screen.getByRole('time')).toHaveAttribute('datetime', '2026-12-01T10:00:00')
    })

    it('빈 곳을 눌러도 리뷰 상세로 이동', async () => {
        const { events, getLocation } = renderLine()

        await events.click(screen.getByRole('article'))

        expect(getLocation().pathname).toBe('/reviews/7')
    })

    it('본인 리뷰는 확인을 거쳐 삭제', async () => {
        api.delete.mockResolvedValue({})
        const { events } = renderLine({ user: { id: 3, username: 'june' } })

        await events.click(screen.getByRole('button', { name: '리뷰 메뉴' }))
        await events.click(screen.getByRole('menuitem', { name: '삭제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '삭제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/reviews/7')
        await waitFor(() => expect(screen.queryByRole('article')).not.toBeInTheDocument())
    })
})
