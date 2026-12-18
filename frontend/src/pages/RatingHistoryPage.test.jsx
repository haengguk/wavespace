import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import RatingHistoryPage from './RatingHistoryPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const thisYear = new Date().getFullYear()
const REVIEWS = [
    {
        id: 11, targetType: 'ALBUM', rating: 4.5, comment: '좋음', createdAt: `${thisYear}-12-04T10:00:00`,
        itunesCollectionId: 5, albumTitle: 'OK Computer', albumArtist: 'Radiohead', albumImageUrl: null,
    },
    {
        id: 12, targetType: 'ARTIST', rating: 5, comment: '', createdAt: '2024-11-30T10:00:00',
        artistName: 'Frank Ocean', itunesArtistId: 9, artistImage: null,
    },
]

// 목록 스냅숏이 주소별로 남으므로 테스트마다 다른 회원 번호 사용
function mockApi(userId, content = REVIEWS) {
    api.get.mockImplementation((url) => {
        if (url === `/api/users/${userId}`) return Promise.resolve({ data: { id: userId, username: 'needy' } })
        if (url.startsWith(`/api/users/${userId}/reviews`)) return Promise.resolve({ data: { content, last: true } })
        return Promise.reject(new Error(`unexpected ${url}`))
    })
}

const renderHistory = (userId, search = '', user = null) =>
    renderWithProviders(<RatingHistoryPage />, { route: `/users/${userId}/history${search}`, path: '/users/:userId/history', user })

// 올해 날짜는 해마다 요일이 달라 계산. 화면에 보이는 일·요일이 이름에 그대로 들어가는 형식
const spoken = (value) => {
    const date = new Date(value)
    return `${date.getMonth() + 1}월 ${date.getDate()}일 ${'일월화수목금토'[date.getDay()]}요일`
}

describe('RatingHistoryPage', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('날짜 칸·대상·별점이 든 행을 보이고 행은 리뷰로 연결', async () => {
        mockApi(7)
        renderHistory(7)

        expect(await screen.findByRole('heading', { name: 'needy님의 평가 기록' })).toBeInTheDocument()
        const rows = await screen.findAllByRole('link', { name: /점 평가/ })
        expect(rows).toHaveLength(2)
        expect(rows[0]).toHaveAccessibleName(`앨범 OK Computer, Radiohead, ${spoken(REVIEWS[0].createdAt)}, 4.5점 평가, 리뷰 있음`)
        expect(rows[0]).toHaveAttribute('href', '/reviews/11')
        expect(within(rows[0]).getByText('4')).toBeInTheDocument()
        expect(screen.getByRole('heading', { level: 2, name: `${thisYear}년 12월` })).toBeInTheDocument()
        expect(within(rows[0]).getByText('Radiohead · 앨범')).toBeInTheDocument()
        // 리뷰 글은 줄 안에서 바로 읽힘
        expect(within(rows[0]).getByText('좋음')).toBeInTheDocument()
        // 프로필 하위 화면이라 뒤로 줄은 늘 그 회원 프로필로
        expect(screen.getByRole('link', { name: 'needy' })).toHaveAttribute('href', '/users/7')
        expect(screen.getByRole('heading', { level: 2, name: '2024년 11월' })).toBeInTheDocument()
        expect(rows[1]).toHaveAccessibleName('아티스트 Frank Ocean, 2024년 11월 30일 토요일, 5점 평가')
        expect(api.get).toHaveBeenCalledWith('/api/users/7/reviews?sort=createdAt%2Cdesc', expect.objectContaining({ params: { page: 0, size: 20 } }))
    })

    it('내 기록은 회원 정보를 기다리지 않고 처음부터 내 평가 기록이고, 뒤로 줄은 내 프로필로', async () => {
        mockApi(8)
        renderHistory(8, '', { id: 8, username: 'needy' })

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('내 평가 기록')
        expect(document.title).toMatch(/^내 평가 기록 · /)
        expect(screen.getByRole('link', { name: '내 프로필' })).toHaveAttribute('href', '/profile')

        await screen.findAllByRole('link', { name: /점 평가/ })
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('내 평가 기록')
        expect(document.title).toMatch(/^내 평가 기록 · /)
    })

    it('로그인했어도 다른 회원의 기록은 그 회원 이름으로', async () => {
        mockApi(14)
        renderHistory(14, '', { id: 8, username: 'me' })

        expect(await screen.findByRole('heading', { level: 1, name: 'needy님의 평가 기록' })).toBeInTheDocument()
        // 문서 제목은 글자가 그려진 뒤의 effect에서 바뀌어 바로 확인하면 이전 제목일 수 있음
        await waitFor(() => expect(document.title).toMatch(/^needy님의 평가 기록 · /))
    })

    it('주소의 정렬·종류를 그대로 요청에 싣고, 결과가 없으면 조건 안내', async () => {
        mockApi(8, [])
        renderHistory(8, '?sort=high&type=ALBUM')

        expect(await screen.findByText('조건에 맞는 평가가 없습니다')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/8/reviews?sort=ratingHalf%2Cdesc&type=ALBUM', expect.anything())
        expect(screen.getByRole('combobox', { name: '정렬 별점 높은 순' })).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: '앨범' })).toBeChecked()
    })

    it('같은 날의 둘째 줄부터는 날짜를 비우고, 별점순에서는 줄마다 월까지 보임', async () => {
        const sameDay = [REVIEWS[0], { ...REVIEWS[0], id: 13, albumTitle: 'Kid A', createdAt: `${thisYear}-12-04T09:00:00` }, { ...REVIEWS[1], id: 14, createdAt: `${thisYear}-12-03T09:00:00` }]
        mockApi(11, sameDay)
        const { unmount } = renderHistory(11)
        const rows = await screen.findAllByRole('link', { name: /점 평가/ })
        expect(within(rows[0]).getByText('4')).toBeInTheDocument()
        expect(within(rows[1]).queryByText('4')).not.toBeInTheDocument()
        expect(within(rows[2]).getByText('3')).toBeInTheDocument()
        expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1)
        unmount()

        mockApi(12, [...sameDay, REVIEWS[1]])
        renderHistory(12, '?sort=high')
        const sorted = await screen.findAllByRole('link', { name: /점 평가/ })
        expect(within(sorted[1]).getByText('12월')).toBeInTheDocument()
        // 올해가 아닌 기록은 연도를 붙여 표기
        expect(within(sorted[3]).getByText('24.11')).toBeInTheDocument()
        expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    })

    it('날짜를 비운 줄도 이름에는 날짜가 있고, 리뷰 글은 제목과 본문 앞부분을 설명으로 읽음', async () => {
        const long = '가'.repeat(500)
        mockApi(13, [
            { ...REVIEWS[0], headline: '올해의 앨범', comment: long },
            { ...REVIEWS[0], id: 13, albumTitle: 'Kid A', createdAt: `${thisYear}-12-04T09:00:00` },
            { ...REVIEWS[1], id: 14, createdAt: `${thisYear}-12-03T09:00:00` },
        ])
        renderHistory(13)
        const rows = await screen.findAllByRole('link', { name: /점 평가/ })

        expect(rows[0]).toHaveAccessibleDescription(`올해의 앨범 ${'가'.repeat(200)}…`)
        expect(rows[1].querySelector('time')).toBeNull()
        expect(rows[1]).toHaveAccessibleName(`앨범 Kid A, Radiohead, ${spoken(`${thisYear}-12-04T09:00:00`)}, 4.5점 평가, 리뷰 있음`)
        expect(rows[1]).toHaveAccessibleDescription('좋음')
        expect(rows[2]).not.toHaveAttribute('aria-describedby')
    })

    it('종류를 바꾸면 주소에 남기고 그 종류만 다시 읽음', async () => {
        mockApi(10)
        const { events, getLocation } = renderHistory(10, '?sort=low')

        await events.click(await screen.findByRole('radio', { name: '곡' }))
        expect(getLocation().search).toBe('?sort=low&type=SONG')
        expect(api.get).toHaveBeenCalledWith('/api/users/10/reviews?sort=ratingHalf%2Casc&type=SONG', expect.anything())

        await events.click(screen.getByRole('radio', { name: '전체' }))
        expect(getLocation().search).toBe('?sort=low')
    })

    it('모르는 값은 기본값으로 돌리고 평가가 없으면 빈 상태', async () => {
        mockApi(9, [])
        renderHistory(9, '?sort=weird&type=VIDEO')

        expect(await screen.findByText('아직 평가가 없습니다')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/9/reviews?sort=createdAt%2Cdesc', expect.anything())
    })
})
