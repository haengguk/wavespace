import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { clearListSnapshots } from '../hooks/useListSnapshot'
import { renderWithProviders } from '../test/render'
import UserProfilePage from './UserProfilePage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

const ME = { user: { id: 1, username: '파도' } }
const PROFILE = { id: 2, username: 'mellow_jin', bio: '', avatarPath: null, reviewCount: 1, listenCount: 0, listenLaterCount: 4, postCount: 2, listCount: 0, followerCount: 4, followingCount: 3, followedByMe: false, writtenReviewCount: 1 }
const REVIEW = { id: 41, targetType: 'SONG', rating: 4, headline: '다정한 4분', comment: '', userId: 2, username: 'mellow_jin', likeCount: 0, commentCount: 0, liked: false, createdAt: '2026-12-02T10:00:00', songItunesTrackId: 1001, songTitle: 'Yellow', songArtist: 'Coldplay' }
const page = (content) => ({ content, last: true, number: 0, totalElements: content.length })

const RESPONSES = {
    '/api/users/2': PROFILE,
    '/api/users/2/picks': [],
    '/api/users/2/activities': { items: [], nextCursor: null },
    '/api/users/2/rating-stats': { count: 1, average: 4, distribution: [{ rating: 4, count: 1 }] },
    '/api/users/2/taste-match': { status: 'NONE', matchPercent: null, overlapCount: 0, averageGap: null, minOverlap: 5, sharedFavorites: [] },
    '/api/users/2/reviews': page([REVIEW]),
}

const renderPage = (overrides = {}) => {
    const table = { ...RESPONSES, ...overrides }
    api.get.mockImplementation((url) => {
        const data = table[url.split('?')[0]]
        if (data === undefined) return Promise.reject(new Error(`예상하지 않은 요청: ${url}`))
        return data instanceof Error ? Promise.reject(data) : Promise.resolve({ data })
    })
    return renderWithProviders(
        <Routes>
            <Route path="/users/:userId" element={<UserProfilePage />} />
            <Route path="/profile" element={<p>내 프로필 화면</p>} />
        </Routes>,
        { ...ME, route: '/users/2' },
    )
}

describe('UserProfilePage', () => {
    beforeEach(() => {
        clearListSnapshots()
        api.get.mockReset()
        api.put.mockReset()
    })

    it('팔로우하면 단추와 머리의 팔로워 수가 함께 바뀜', async () => {
        api.put.mockResolvedValue({})
        const { events } = renderPage()

        await events.click(await screen.findByRole('button', { name: '팔로우, mellow_jin' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/2/follow')
        expect(screen.getByRole('button', { name: '팔로잉, mellow_jin' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: /^팔로워/ })).toHaveTextContent('5')
    })

    it('운영자 프로필은 소개와 쓴 글만 보이고 팔로우·취향·평가·다른 탭은 없음', async () => {
        renderPage({
            '/api/users/2': { ...PROFILE, username: 'wavespace', operator: true, bio: 'Wavespace 소식을 전합니다', postCount: 1 },
            '/api/users/2/posts': page([{ id: 9, title: '첫 공지', createdAt: '2026-12-22T10:00:00', likeCount: 0, commentCount: 0 }]),
        })

        expect(await screen.findByRole('link', { name: '첫 공지' })).toHaveAttribute('href', '/board/9')
        expect(screen.getByText('운영자')).toBeInTheDocument()
        expect(screen.getByText('Wavespace 소식을 전합니다')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: '게시글 1' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: /팔로우|팔로워|팔로잉/ })).toBeNull()
        expect(screen.queryByRole('tablist')).toBeNull()
        expect(screen.queryByRole('link', { name: /평가/ })).toBeNull()
    })

    it('일반 회원 프로필에는 운영자 표시가 없음', async () => {
        renderPage()

        expect(await screen.findByRole('button', { name: '팔로우, mellow_jin' })).toBeInTheDocument()
        expect(screen.queryByText('운영자')).toBeNull()
    })

    it('머리의 평가 수는 전체(별점만 포함)이고 평가 기록으로, 리뷰 탭은 글 있는 리뷰 수와 목록', async () => {
        renderPage({ '/api/users/2': { ...PROFILE, reviewCount: 3, writtenReviewCount: 1 } })

        const ratings = await screen.findByRole('link', { name: /^평가/ })
        expect(ratings).toHaveTextContent('3')
        expect(ratings).toHaveAttribute('href', '/users/2/history')
        // 평점은 요약 차트라 머리에 링크 없음. 평가 기록 길은 머리 숫자와 최근 활동 쪽
        expect(await screen.findByText('평가 1개')).toBeInTheDocument()
        expect(screen.queryByRole('link', { name: /^평점/ })).toBeNull()
        await screen.findByText('다정한 4분')
        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toContain('리뷰 1')
        expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/api/users/2/reviews?hasText=true'), expect.anything())
    })

    it('탭 라벨에 개수를 붙이고 0개면 생략', async () => {
        renderPage()

        await screen.findByText('다정한 4분')
        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['리뷰 1', '들은 기록', '나중에 듣기 4', '게시글 2', '리스트'])
    })

    it('리뷰 줄마다 같은 작성자를 되풀이하지 않음', async () => {
        renderPage()

        expect(await screen.findByText('다정한 4분')).toBeInTheDocument()
        expect(screen.getByText('mellow_jin')).toBe(screen.getByRole('heading', { level: 1 }))
        expect(await screen.findByRole('region', { name: '평점' })).toBeInTheDocument()
    })

    it('최애를 불러오지 못해도 프로필은 그대로', async () => {
        renderPage({ '/api/users/2/picks': new Error('Network Error') })

        expect(await screen.findByRole('heading', { level: 1, name: 'mellow_jin' })).toBeInTheDocument()
        expect(screen.queryByRole('region', { name: '최애' })).toBeNull()
    })

    it('없는 회원이면 없음 안내', async () => {
        renderPage({ '/api/users/2': Object.assign(new Error('not found'), { response: { status: 404 } }) })

        expect(await screen.findByRole('heading', { level: 1, name: '사용자를 찾을 수 없습니다' })).toBeInTheDocument()
    })

    it('본인 주소면 내 프로필로 이동', async () => {
        renderPage({ '/api/users/2': { ...PROFILE, username: '파도' } })

        expect(await screen.findByText('내 프로필 화면')).toBeInTheDocument()
    })
})
