import { screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { PlayerContext } from '../../context/playerState'
import { renderWithProviders } from '../../test/render'
import FeedItem from './FeedItem'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

// 수정 창은 지연 로딩이라 부하 때 첫 조회가 늦지 않도록 미리 받아 둠
beforeAll(() => import('../ui/ReviewDialog'))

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

function renderItem(item, options) {
    return renderWithProviders(
        <PlayerContext.Provider value={idlePlayer}>
            <FeedItem item={item} />
        </PlayerContext.Provider>,
        options,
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

    it('다른 사람 리뷰에는 신고 단추를, 본인 리뷰에는 수정·삭제 단추를 보임', () => {
        const { unmount } = renderItem(reviewItem({ rating: 4 }), { user: { id: 99, username: 'other' } })
        expect(screen.getByRole('button', { name: '신고' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '수정' })).toBeNull()
        unmount()

        renderItem(reviewItem({ rating: 4 }), { user: { id: 6, username: 'vinyl_hunter' } })
        expect(screen.getByRole('button', { name: '수정' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '삭제' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '신고' })).toBeNull()
    })

    it('수정 저장 알림은 수정 창이 닫힌 뒤에 띄워 배경막 아래에 깔리지 않음', async () => {
        api.put.mockResolvedValue({})
        const { events } = renderItem(reviewItem({ rating: 4, comment: '다시 들어도 좋습니다.' }), { user: { id: 6, username: 'vinyl_hunter' } })

        await events.click(screen.getByRole('button', { name: '수정' }))
        const dialog = await screen.findByRole('dialog')
        await events.click(within(dialog).getByRole('button', { name: '저장' }))

        expect(api.put).toHaveBeenCalledWith('/api/reviews/411', expect.objectContaining({ rating: 4 }))
        // 저장 완료를 잠깐 보여 주는 동안 창은 열려 있고 알림은 아직 없음
        expect(screen.getByRole('dialog')).toBeInTheDocument()
        expect(screen.queryByText('평가를 수정했습니다.')).toBeNull()

        expect(await screen.findByText('평가를 수정했습니다.', {}, { timeout: 3000 })).toBeInTheDocument()
        expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('앨범·아티스트 평가를 고칠 때 본문 안내 문구는 그 대상 종류로', async () => {
        const owner = { user: { id: 6, username: 'vinyl_hunter' } }
        const { events, unmount } = renderItem(reviewItem({ targetType: 'ALBUM', albumTitle: 'OK Computer', albumArtist: 'Radiohead', itunesCollectionId: 1097861387 }), owner)
        await events.click(screen.getByRole('button', { name: '수정' }))
        expect(await screen.findByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 앨범에 대한 생각을 남겨 주세요.')
        unmount()

        const artist = renderItem(reviewItem({ targetType: 'ARTIST', artistName: 'Radiohead' }), owner)
        await artist.events.click(screen.getByRole('button', { name: '수정' }))
        expect(await screen.findByLabelText(/리뷰 \(선택\)/)).toHaveAttribute('placeholder', '이 아티스트에 대한 생각을 남겨 주세요.')
    })
})
