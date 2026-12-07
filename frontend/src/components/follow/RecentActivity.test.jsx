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

    it('최근 활동은 4개만 보이고 제목 화살표는 평가 기록 화면으로', async () => {
        api.get.mockResolvedValue({ data: { items: [1, 2, 3, 4, 5].map(activity), nextCursor: 'next' } })
        renderWithProviders(<RecentActivity userId={7} />)

        expect(await screen.findAllByRole('link', { name: /점 평가/ })).toHaveLength(4)
        expect(screen.getByRole('link', { name: '최근 활동 평가 기록 전체 보기' })).toHaveAttribute('href', '/users/7/history')
        expect(screen.queryByRole('button', { name: '더 보기' })).toBeNull()
        expect(api.get).toHaveBeenCalledWith('/api/users/7/activities', { params: { size: 4 } })
    })

    it('평가가 없으면 화살표 없이 빈 상태', async () => {
        // 목록 스냅숏이 주소별로 남으므로 다른 회원 번호 사용
        api.get.mockResolvedValue({ data: { items: [], nextCursor: null } })
        renderWithProviders(<RecentActivity userId={8} />)

        expect(await screen.findByText('아직 평가가 없습니다')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: /평가 기록 전체 보기/ })).toBeNull()
    })
})
