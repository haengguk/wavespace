import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import RecentActivity from './RecentActivity'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn() } }))

const activity = (id) => ({
    activityId: id,
    type: 'REVIEW',
    review: { id, targetType: 'SONG', rating: 4, comment: '', song: { id, title: `곡 ${id}`, artist: '가수', imageUrl: null } },
})

describe('RecentActivity', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('최근 활동은 최대 10개를 받아 캐러셀 끝에 더 보기 카드를 두고 데스크톱에서는 4개만 노출', async () => {
        const items = Array.from({ length: 12 }, (_, index) => activity(index + 1))
        api.get.mockResolvedValue({ data: { items, nextCursor: 'next' } })
        renderWithProviders(<RecentActivity userId={7} />)

        const links = await screen.findAllByRole('link', { name: /점 평가/ })
        expect(links).toHaveLength(10)
        expect(links[3].closest('li')).not.toHaveClass('sm:hidden')
        expect(links[4].closest('li')).toHaveClass('sm:hidden')
        expect(screen.getByRole('link', { name: '최근 활동 평가 기록 모두 보기' })).toHaveAttribute('href', '/users/7/history')
        expect(screen.getByRole('link', { name: '모두 보기' })).toHaveAttribute('href', '/users/7/history')
        expect(api.get).toHaveBeenCalledWith('/api/users/7/activities', expect.objectContaining({ params: { size: 10 } }))
    })

    it('타일의 이름에는 화면에 보이는 제목·아티스트·별점이 모두 들어감', async () => {
        const review = { rating: 4.5, comment: '좋음' }
        api.get.mockResolvedValue({
            data: {
                items: [
                    { activityId: 1, review: { ...review, id: 1, targetType: 'ALBUM', albumTitle: 'OK Computer', albumArtist: 'Radiohead' } },
                    { activityId: 2, review: { ...review, id: 2, targetType: 'ARTIST', artistName: 'Frank Ocean', comment: '' } },
                    { ...activity(3), activityId: 3 },
                ],
                nextCursor: null,
            },
        })
        renderWithProviders(<RecentActivity userId={10} />)

        const links = await screen.findAllByRole('link', { name: /점 평가/ })
        expect(links[0]).toHaveAccessibleName('앨범 OK Computer, Radiohead, 4.5점 평가, 리뷰 있음')
        expect(links[1]).toHaveAccessibleName('아티스트 Frank Ocean, 4.5점 평가')
        expect(links[2]).toHaveAccessibleName('곡 3, 가수, 4점 평가')
    })

    it('다음 페이지가 없으면 끝 더 보기 카드를 숨김', async () => {
        api.get.mockResolvedValue({ data: { items: [1, 2, 3].map(activity), nextCursor: null } })
        renderWithProviders(<RecentActivity userId={9} />)

        expect(await screen.findAllByRole('link', { name: /점 평가/ })).toHaveLength(3)
        expect(screen.queryByRole('link', { name: '모두 보기' })).toBeNull()
    })

    it('평가가 없으면 화살표 없이 빈 상태', async () => {
        // 목록 스냅숏이 주소별로 남으므로 다른 회원 번호 사용
        api.get.mockResolvedValue({ data: { items: [], nextCursor: null } })
        renderWithProviders(<RecentActivity userId={8} />)

        expect(await screen.findByText('아직 평가가 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: /평가 기록 모두 보기/ })).toBeNull()
    })
})
