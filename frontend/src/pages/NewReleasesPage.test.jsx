import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import NewReleasesPage from './NewReleasesPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const release = (id, overrides = {}) => ({
    itunesCollectionId: id,
    title: `앨범 ${id}`,
    artist: '가수',
    imageUrl: null,
    releaseDate: '2026-12-01',
    recordType: 'ALBUM',
    genre: 'K-Pop',
    ratingCount: 0,
    averageRating: null,
    chartRank: null,
    ...overrides,
})

const page = (items, { totalPages = items.length ? 1 : 0, sort = 'hot', type = 'album' } = {}) => ({
    data: { items, page: 0, size: 24, totalElements: items.length, totalPages, sort, type, from: '2026-11-05', to: '2026-12-03' },
})

// 주소별 응답. 신보 목록은 releases, 장르 목록은 빈 배열
function respond(releases, options) {
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/genres')) return Promise.resolve({ data: [] })
        return Promise.resolve(page(releases, options))
    })
}

const requestedUrls = () => api.get.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/api/albums/new-releases'))

describe('NewReleasesPage', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('기본은 화제순 앨범·EP이고 커버 아래에 발매일·형태·차트 순위를 보임', async () => {
        respond([
            release(1, { title: 'Whiplash - EP', recordType: 'EP', releaseDate: '2026-11-27', chartRank: 12 }),
            release(2, { recordType: 'ALBUM', releaseDate: '2026-11-20' }),
        ])

        renderWithProviders(<NewReleasesPage />, { route: '/new-releases' })

        expect(await screen.findByRole('heading', { level: 1, name: '새로 나온 앨범' })).toBeInTheDocument()
        const firstLink = await screen.findByRole('link', { name: 'Whiplash' })
        expect(firstLink).toHaveAttribute('href', '/albums/1')
        // 카드는 제목 링크와 아티스트 링크를 나눠 가지므로 칸 단위로 확인
        const first = firstLink.closest('li')
        expect(within(first).queryByText('Whiplash - EP')).not.toBeInTheDocument()
        expect(within(first).getByRole('link', { name: release(1).artist })).toHaveAttribute('href', `/artists/${encodeURIComponent(release(1).artist)}`)
        // 셋째 줄 구분점은 CSS로 그리므로 항목 글자만 확인
        expect(within(first).getByText('11월 27일')).toBeInTheDocument()
        expect(within(first).getByText('EP')).toBeInTheDocument()
        expect(within(first).getByText('차트 12위')).toBeInTheDocument()
        // 정규 앨범은 형태를 생략
        const second = screen.getByRole('link', { name: /앨범 2/ }).closest('li')
        expect(within(second).getByText('11월 20일')).toBeInTheDocument()
        expect(within(second).queryByText('앨범')).not.toBeInTheDocument()
        // 화제순은 주 단위로 끊지 않음
        expect(screen.queryByRole('heading', { name: '이번 주' })).not.toBeInTheDocument()

        const url = requestedUrls()[0]
        expect(url).toContain('sort=hot')
        expect(url).toContain('type=album')
        expect(url).toContain('page=0')
        expect(url).toContain('size=24')
    })

    it('최신순은 서버 기준 오늘로 달력 주마다 소제목을 붙임', async () => {
        respond([
            release(1, { releaseDate: '2026-12-02' }),
            release(2, { releaseDate: '2026-11-30' }),
            release(3, { releaseDate: '2026-11-25' }),
            release(4, { releaseDate: '2026-11-12' }),
        ], { sort: 'latest' })

        renderWithProviders(<NewReleasesPage />, { route: '/new-releases?sort=latest' })

        const thisWeek = await screen.findByRole('region', { name: '이번 주' })
        const albumLinks = (region) => within(region).getAllByRole('link').filter((link) => link.getAttribute('href').startsWith('/albums/'))
        expect(albumLinks(thisWeek)).toHaveLength(2)
        expect(albumLinks(screen.getByRole('region', { name: '지난주' }))).toHaveLength(1)
        expect(albumLinks(screen.getByRole('region', { name: '3주 전' }))).toHaveLength(1)
        expect(requestedUrls()[0]).toContain('sort=latest')
    })

    it('앨범이 없으면 싱글 포함으로 넓히는 단추를 보이고 주소에 남김', async () => {
        respond([])

        const { events, getLocation } = renderWithProviders(<NewReleasesPage />, { route: '/new-releases' })

        expect(await screen.findByText('최근 4주 안에 나온 앨범이 없습니다')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '싱글 포함으로 보기' }))

        expect(getLocation().search).toBe('?type=all')
        await vi.waitFor(() => expect(requestedUrls().at(-1)).toContain('type=all'))
    })

    it('페이지를 넘기면 주소는 1부터, API는 0부터 셈', async () => {
        respond(Array.from({ length: 3 }, (_, index) => release(index + 1)), { totalPages: 2 })

        const { events, getLocation } = renderWithProviders(<NewReleasesPage />, { route: '/new-releases?genre=KPOP' })

        await events.click(await screen.findByRole('button', { name: '2페이지' }))

        expect(getLocation().search).toBe('?genre=KPOP&page=2')
        await vi.waitFor(() => expect(requestedUrls().at(-1)).toContain('page=1'))
        expect(requestedUrls().at(-1)).toContain('genre=KPOP')
    })
})
