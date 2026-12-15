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

    it('발매 연도는 연대로만 고르고, 예전 주소의 한 해는 그대로 거르고 글자로 보임', async () => {
        const { events, getLocation } = renderWithProviders(<RankingsPage />, { route: '/rankings?year=2024' })

        const pill = await screen.findByRole('combobox', { name: '발매 연도 2024년' })
        expect(lastQuery().get('year')).toBe('2024')

        await events.click(pill)
        const labels = screen.getAllByRole('option').map((option) => option.textContent)
        expect(labels[0]).toBe('전체')
        expect(labels.slice(1).every((label) => /^\d{3}0년대$/.test(label))).toBe(true)
        await events.click(screen.getByRole('option', { name: '2020년대' }))
        expect(getLocation().search).toBe('?decade=2020')
        expect(lastQuery().get('year')).toBeNull()
        expect(lastQuery().get('decade')).toBe('2020')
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

    it('정렬을 바꾸면 주소에 남기고, 기본값으로 돌아오면 주소에서 뺌', async () => {
        const { events, getLocation } = renderWithProviders(<RankingsPage />, { route: '/rankings?genre=ROCK' })

        await events.click(await screen.findByRole('combobox', { name: '정렬 평점 높은 순' }))
        await events.click(screen.getByRole('option', { name: '평가 많은 순' }))
        expect(getLocation().search).toBe('?sort=popular&genre=ROCK')

        await events.click(screen.getByRole('combobox', { name: '정렬 평가 많은 순' }))
        await events.click(screen.getByRole('option', { name: '평점 높은 순' }))
        expect(getLocation().search).toBe('?genre=ROCK')
    })

    it('순위 줄에 순위·제목·아티스트·평점을 보이고 제목은 상세로 감', async () => {
        const item = { rank: 1, type: 'SONG', itunesId: 42, title: 'Creep', artist: 'Radiohead', imageUrl: null, releaseYear: 1992, averageRating: 4.5, ratingCount: 1200 }
        api.get.mockImplementation((url) => Promise.resolve(url.startsWith('/api/rankings') ? { data: { ...EMPTY_RANKING.data, items: [item] } } : { data: [] }))
        renderWithProviders(<RankingsPage />, { route: '/rankings?type=SONG' })

        expect(await screen.findByRole('link', { name: 'Creep' })).toHaveAttribute('href', '/songs/42')
        const row = screen.getByRole('listitem')
        expect(row).toHaveTextContent('1위')
        expect(row).toHaveTextContent('Radiohead · 1992')
        expect(row).toHaveTextContent('4.5')
        expect(row).toHaveTextContent('평가 1,200')
    })

    it.each([
        ['SONG', { album: 'Pablo Honey - EP', itunesCollectionId: 7, genre: '록' }, ['앨범 Pablo Honey', '장르 록'], ['발매 연도']],
        ['ALBUM', { genre: '록' }, ['장르 록', '발매 연도 1992'], ['앨범 ']],
        ['ARTIST', { artist: null, releaseYear: null, genre: '록' }, ['장르 록'], ['앨범 ', '발매 연도']],
    ])('%s 순위는 제목과 평점 사이에 그 대상의 열을 둠', async (type, extra, shown, hidden) => {
        const item = { rank: 1, type, itunesId: 42, title: 'Creep', artist: 'Radiohead', imageUrl: null, releaseYear: 1992, averageRating: 4.5, ratingCount: 3, ...extra }
        api.get.mockImplementation((url) => Promise.resolve(url.startsWith('/api/rankings') ? { data: { ...EMPTY_RANKING.data, items: [item] } } : { data: [] }))
        renderWithProviders(<RankingsPage />, { route: `/rankings?type=${type}` })

        const row = await screen.findByRole('listitem')
        shown.forEach((text) => expect(row).toHaveTextContent(text))
        hidden.forEach((text) => expect(row).not.toHaveTextContent(text))
        if (type === 'SONG') expect(screen.getByRole('link', { name: 'Pablo Honey' })).toHaveAttribute('href', '/albums/7')
    })
})
