import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import FeedItem from './FeedItem'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const idlePlayer = { current: null, playing: false, play: vi.fn(), toggle: vi.fn(), isCurrent: () => false }

const reviewItem = (review) => ({
    type: 'REVIEW',
    actor: { id: 6, username: 'vinyl_hunter', avatarPath: null },
    review: {
        id: 411,
        targetType: 'SONG',
        rating: 4,
        headline: null,
        comment: '',
        likeCount: 0,
        commentCount: 0,
        liked: false,
        createdAt: '2026-12-02T10:00:00',
        songItunesTrackId: 1097861836,
        songTitle: 'Karma Police',
        songArtist: 'Radiohead',
        ...review,
    },
})

function renderItem(item) {
    return renderWithProviders(
        <PlayerContext.Provider value={idlePlayer}>
            <FeedItem item={item} />
        </PlayerContext.Provider>,
    )
}

describe('FeedItem', () => {
    it('평점만 남긴 평가는 별점 링크 이름 앞에 목적지를 붙임', () => {
        renderItem(reviewItem({ rating: 3.5 }))

        expect(screen.getByRole('link', { name: '리뷰 보기, 5점 만점에 3.5점' })).toHaveAttribute('href', '/reviews/411')
    })

    it('본문이 있으면 링크 이름은 본문 그대로', () => {
        renderItem(reviewItem({ comment: '앨범 안에서 가장 친절한 곡.' }))

        expect(screen.getByRole('link', { name: /앨범 안에서 가장 친절한 곡/ })).toHaveAttribute('href', '/reviews/411')
        expect(screen.queryByRole('link', { name: /^리뷰 보기/ })).toBeNull()
    })
})
