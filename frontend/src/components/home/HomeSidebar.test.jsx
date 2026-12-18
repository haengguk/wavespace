import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import HomeSidebar from './HomeSidebar'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const USER = { id: 7, username: 'listener', role: 'USER' }

const mock = ({ lists = [], people = [], posts = [], concerts = [] }) => {
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/concerts')) return Promise.resolve({ data: { items: concerts } })
        if (url.startsWith('/api/lists')) return lists instanceof Error ? Promise.reject(lists) : Promise.resolve({ data: { content: lists } })
        if (url.startsWith('/api/users/me/follow-suggestions')) return Promise.resolve({ data: people })
        return Promise.resolve({ data: { content: posts } })
    })
}

describe('HomeSidebar', () => {
    it('리스트·추천 회원·최근 글을 줄 목록으로 보여 줌', async () => {
        mock({
            lists: [{ id: 3, title: '겨울밤 드라이브', owner: { username: '하늘색필름' }, itemCount: 10, likeCount: 12, commentCount: 3, previewImages: [] }],
            people: [{ id: 9, username: '기타소리' }],
            posts: [{ id: 5, title: '요즘 듣는 국내 밴드', commentCount: 2 }],
        })
        renderWithProviders(<HomeSidebar />, { user: USER })

        const list = await screen.findByRole('link', { name: /겨울밤 드라이브/ })
        expect(list).toHaveAttribute('href', '/lists/3')
        expect(list).toHaveTextContent('하늘색필름 · 10개')
        expect(await screen.findByRole('button', { name: '팔로우, 기타소리' })).toBeInTheDocument()
        const post = await screen.findByRole('link', { name: /요즘 듣는 국내 밴드/ })
        expect(post).toHaveAttribute('href', '/board/5')
        expect(within(post).getByText('개 댓글', { exact: false })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '인기 리스트 모두 보기' })).toHaveAttribute('href', '/lists')
    })

    it('내한 공연 줄 목록에 KOPIS 출처를 함께 두고, 모두 보기는 내한 조건이 켜진 공연 화면으로 감', async () => {
        mock({
            concerts: [{ kopisId: 'PF1', title: '펜트하우스 내한 공연', startDate: '2026-12-19', endDate: '2026-12-19', status: 'UPCOMING', area: '서울특별시', venueName: '예스24 라이브홀', posterUrl: null }],
        })
        renderWithProviders(<HomeSidebar />, { user: USER })

        const concert = await screen.findByRole('link', { name: /펜트하우스 내한 공연/ })
        expect(concert).toHaveAttribute('href', '/concerts/PF1')
        expect(api.get.mock.calls.map(([url]) => url)).toContain('/api/concerts?status=UPCOMING&foreignTour=true&page=0&size=3')
        expect(screen.getByRole('link', { name: '다가오는 내한 공연 모두 보기' })).toHaveAttribute('href', '/concerts?foreign=1')
        expect(screen.getByRole('link', { name: /공연예술통합전산망/ })).toHaveAttribute('href', 'https://www.kopis.or.kr')
    })

    it('공연이 없으면 출처까지 통째로 숨김', async () => {
        mock({ posts: [{ id: 5, title: '요즘 듣는 국내 밴드', commentCount: 0 }] })
        renderWithProviders(<HomeSidebar />, { user: USER })

        await screen.findByRole('link', { name: /요즘 듣는 국내 밴드/ })
        expect(screen.queryByRole('heading', { name: '다가오는 내한 공연' })).toBeNull()
        expect(screen.queryByRole('link', { name: /공연예술통합전산망/ })).toBeNull()
    })

    it('비어 있는 묶음은 숨기고 실패한 묶음은 한 줄로 알림', async () => {
        mock({ lists: new Error('network'), posts: [{ id: 5, title: '요즘 듣는 국내 밴드', commentCount: 0 }] })
        renderWithProviders(<HomeSidebar />, { user: USER })

        expect(await screen.findByText('불러오지 못했습니다.')).toBeInTheDocument()
        await screen.findByRole('link', { name: /요즘 듣는 국내 밴드/ })
        expect(screen.queryByRole('heading', { name: '추천 회원' })).toBeNull()
    })
})
