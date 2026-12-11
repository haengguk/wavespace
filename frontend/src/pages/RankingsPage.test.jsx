import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import RankingsPage from './RankingsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }))

const EMPTY_RANKING = { data: { items: [], sort: 'rating', minRatings: 2, priorWeight: 3, globalAverage: 0 } }

const rankingUrls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/rankings'))
const lastQuery = () => new URLSearchParams(rankingUrls().at(-1).split('?')[1])

describe('RankingsPage 주소와 조건', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockImplementation((url) => Promise.resolve(url.startsWith('/api/genres') ? { data: [] } : EMPTY_RANKING))
    })

    it('주소의 대상·정렬·연대·장르로 제목과 API 조건을 정함', async () => {
        renderWithProviders(<RankingsPage />, { route: '/rankings?type=SONG&sort=week&decade=1990&genre=ROCK' })

        expect(await screen.findByRole('heading', { level: 1, name: '이번 주 인기 곡' })).toBeInTheDocument()
        const query = lastQuery()
        expect(query.get('type')).toBe('SONG')
        expect(query.get('sort')).toBe('week')
        expect(query.get('decade')).toBe('1990')
        expect(query.get('genre')).toBe('ROCK')
    })

    it('모르는 값은 무시하고 기본값(평점 높은 앨범)으로 엶', async () => {
        renderWithProviders(<RankingsPage />, { route: '/rankings?type=PODCAST&sort=hot' })

        expect(await screen.findByRole('heading', { level: 1, name: '평점 높은 앨범' })).toBeInTheDocument()
        expect(lastQuery().get('type')).toBe('ALBUM')
        expect(lastQuery().get('sort')).toBe('rating')
    })

    it('목록 위 대상 탭으로 앨범·곡·아티스트를 바꾸고 정렬은 그대로 둠', async () => {
        const { events, getLocation } = renderWithProviders(<RankingsPage />, { route: '/rankings?sort=week' })

        expect(await screen.findByRole('radio', { name: '앨범' })).toBeChecked()
        await events.click(screen.getByRole('radio', { name: '곡' }))
        expect(getLocation().search).toBe('?type=SONG&sort=week')
        expect(await screen.findByRole('heading', { level: 1, name: '이번 주 인기 곡' })).toBeInTheDocument()

        await events.click(screen.getByRole('radio', { name: '아티스트' }))
        expect(getLocation().search).toBe('?type=ARTIST&sort=week')
        expect(lastQuery().get('type')).toBe('ARTIST')
    })

    it('정렬 기준 안내는 눌렀을 때만 조건 줄 아래에 펼침', async () => {
        const { events } = renderWithProviders(<RankingsPage />, { route: '/rankings?sort=popular' })

        const toggle = await screen.findByRole('button', { name: '정렬 기준 안내' })
        expect(screen.queryByText(/지금까지 받은 평가가 많은 순서/)).toBeNull()
        await events.click(toggle)
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByText(/지금까지 받은 평가가 많은 순서/)).toBeInTheDocument()
    })

    it('정렬을 바꾸면 주소에 남기고, 기본값으로 돌아오면 주소에서 뺌', async () => {
        const { events, getLocation } = renderWithProviders(<RankingsPage />, { route: '/rankings?genre=ROCK' })

        await events.click(await screen.findByRole('combobox', { name: '정렬 평점 높은순' }))
        await events.click(screen.getByRole('option', { name: '평가 많은순' }))
        expect(getLocation().search).toBe('?sort=popular&genre=ROCK')

        await events.click(screen.getByRole('combobox', { name: '정렬 평가 많은순' }))
        await events.click(screen.getByRole('option', { name: '평점 높은순' }))
        expect(getLocation().search).toBe('?genre=ROCK')
    })
})
