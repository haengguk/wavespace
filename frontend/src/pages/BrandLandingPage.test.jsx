import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { LANDING_SONGS } from '../components/landing/landingData'
import { renderWithProviders } from '../test/render'
import BrandLandingPage from './BrandLandingPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

// 별점 카드 곡(EVERYTHING)만 내부 번호까지 응답
const RATED_ID = 1242155576

const SETLIST = {
    id: 'yo2',
    eventDate: '2026-09-09',
    artist: { name: 'YOASOBI' },
    venueName: 'Tokyo Garden Theater',
    cityName: 'Tokyo',
    url: 'https://www.setlist.fm/setlist/yoasobi/2026/tokyo-garden-theater-tokyo-yo2.html',
    sets: [{ songs: [{ name: 'Idol', itunesTrackId: 601, imageUrl: 'https://example.test/601/100x100bb.jpg', previewUrl: 'https://example.test/601.m4a' }] }],
}

function respond() {
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/music/previews/songs?ids=')) {
            return Promise.resolve({ data: LANDING_SONGS.map((item) => ({ itunesTrackId: item.itunesId, previewUrl: `https://example.test/${item.itunesId}.m4a` })) })
        }
        if (url.startsWith('/api/music/ratings?trackIds=')) {
            return Promise.resolve({ data: { songs: LANDING_SONGS.map((item) => ({ itunesId: item.itunesId, reviewCount: 3, averageRating: 4.5 })), albums: [] } })
        }
        if (url.startsWith('/api/concerts')) {
            return Promise.resolve({ data: { items: [{ kopisId: 'PF1', title: '겨울 밤 공연', startDate: '2026-12-20', endDate: '2026-12-20', venueName: '작은 홀', area: '서울특별시' }] } })
        }
        if (url === `/api/songs/itunes/${RATED_ID}`) return Promise.resolve({ data: { id: 22 } })
        if (url === '/api/songs/22/ratings') {
            return Promise.resolve({ data: { distribution: [{ rating: 4, count: 2 }, { rating: 5, count: 1 }] } })
        }
        // 가장 최근 공연은 곡이 아직 없어 건너뛰고 그다음 세트리스트를 씀
        if (url === '/api/artists/YOASOBI/setlists') {
            return Promise.resolve({ data: { setlists: [{ id: 'yo1', songCount: 0 }, { id: 'yo2', songCount: 21 }] } })
        }
        if (url === '/api/setlists/yo2') return Promise.resolve({ data: SETLIST })
        // 운영에서 켜진 제공자만 마무리 문구에 적음(네이버 꺼짐 가정)
        if (url === '/api/auth/providers') return Promise.resolve({ data: ['kakao', 'google'] })
        return Promise.resolve({ data: {} })
    })
}

// 화면에 들어온 것으로 바로 알리는 관찰기(취향 일치율 오름 확인용)
class VisibleObserver {
    constructor(callback) {
        this.callback = callback
    }

    observe() {
        this.callback([{ isIntersecting: true }])
    }

    disconnect() {}
}

const renderPage = () => renderWithProviders(<BrandLandingPage />, { route: '/' })

describe('BrandLandingPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        respond()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('전용 머리·히어로 커버 무대·채움 문단·마무리를 그리고 회원 목록은 부르지 않음', async () => {
        renderPage()

        expect(screen.getByRole('heading', { level: 1, name: /들은 음악을 기록하고,\s*취향이 닮은 사람과 나누세요\./ })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '기능 둘러보기' })).toHaveAttribute('href', expect.stringMatching(/#features$/))
        // 머리 가입 단추는 좁은 화면에서 '시작하기'로 보여도 읽는 이름은 그대로
        expect(within(screen.getByRole('banner')).getByRole('link', { name: '무료로 시작하기' })).toHaveAttribute('href', '/signup')
        expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Wavespace' })).toHaveAttribute('href', '/')
        expect(document.title).toBe('Wavespace - 음악 커뮤니티')
        const anchors = within(screen.getByRole('navigation', { name: '랜딩 바로가기' }))
        expect(anchors.getByRole('link', { name: '기능' })).toHaveAttribute('href', expect.stringMatching(/#features$/))
        expect(anchors.getByRole('link', { name: '디깅' })).toHaveAttribute('href', expect.stringMatching(/#dig$/))
        expect(anchors.getByRole('link', { name: '취향 찾기' })).toHaveAttribute('href', expect.stringMatching(/#taste$/))
        expect(await screen.findByRole('group', { name: '인기 곡 커버. 누르면 30초 미리듣기' })).toBeInTheDocument()

        const intro = screen.getByRole('region', { name: 'Wavespace 소개' })
        expect(intro).toHaveTextContent('남긴 별점이 쌓일수록 매주 디깅에는 처음 듣는 곡이 채워지고, 같은 아티스트를 비슷하게 평가한 사람이 보입니다.')
        // 제목은 모두 마침표로 끝남
        expect(screen.getByRole('heading', { level: 2, name: /오늘 들은 한 곡부터\s*남겨 보세요\./ })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '지금 시작하기' })).toHaveAttribute('href', '/signup')
        expect(await screen.findByText('구글 · 카카오로 바로 시작할 수 있습니다.')).toBeInTheDocument()

        await screen.findAllByRole('button', { name: /30초 미리듣기$/ })
        expect(api.get.mock.calls.some(([url]) => url.startsWith('/api/users'))).toBe(false)
    })

    it('기능 탭 넷은 한 줄 제목·설명과 실제로 동작하는 부품을 보이고, 예시 안내는 커뮤니티 탭에만', async () => {
        const { events } = renderPage()
        const features = within(document.getElementById('features'))
        const panel = () => within(screen.getByRole('tabpanel'))

        expect(features.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['기록', '리스트', '커뮤니티', '공연'])
        expect(panel().getByRole('heading', { level: 3 })).toHaveTextContent('들은 날의 별점과 한 줄이 쌓입니다.')
        expect(features.queryByText(/글쓴이와 문구는 예시입니다/)).not.toBeInTheDocument()
        // 가입 단추는 머리·히어로·마무리에만, 패널에는 기능 둘러보기 하나
        expect(panel().queryByRole('link', { name: '시작하기' })).not.toBeInTheDocument()
        expect(panel().getByRole('link', { name: '리뷰 둘러보기' })).toBeInTheDocument()

        expect(await panel().findByText('평균 4.3점, 평가 3개')).toBeInTheDocument()
        // 빈 별이 0점처럼 보이지 않도록 눌러 보는 자리라는 안내
        expect(panel().getByText('별을 눌러 매겨 보세요. 저장되지 않습니다.')).toBeInTheDocument()
        await events.click(panel().getByRole('radio', { name: '3.5점' }))
        expect(panel().getByText('내 별점 3.5점 · 저장되지 않습니다')).toBeInTheDocument()
        await waitFor(() => expect(panel().getByText('평균 4.1점, 평가 4개')).toBeInTheDocument())

        await events.click(features.getByRole('tab', { name: '리스트' }))
        await events.click(panel().getByRole('radio', { name: '순위 목록' }))
        expect(panel().getByRole('radio', { name: '순위 목록' })).toHaveAttribute('aria-checked', 'true')
        expect(panel().getAllByText('· 3명')).toHaveLength(5)

        await events.click(features.getByRole('tab', { name: '커뮤니티' }))
        expect(await panel().findByText('lowtide')).toBeInTheDocument()
        expect(panel().getByText('글쓴이와 문구는 예시입니다. 곡과 미리듣기는 실제입니다.')).toBeInTheDocument()
        expect(panel().getByText('What a Wonderful World')).toBeInTheDocument()
        await events.click(panel().getByRole('button', { name: '좋아요' }))
        expect(panel().getByRole('button', { name: '좋아요 취소' })).toHaveAttribute('aria-pressed', 'true')

        await events.click(features.getByRole('tab', { name: '공연' }))
        expect(panel().getByRole('link', { name: /겨울 밤 공연/ })).toHaveAttribute('href', '/concerts/PF1')
        expect(await panel().findByText('Idol')).toBeInTheDocument()
        expect(panel().getByRole('link', { name: '세트리스트 모두 보기' })).toHaveAttribute('href', '/setlists/yo2')
        expect(panel().getByRole('link', { name: 'YOASOBI setlist on setlist.fm' })).toHaveAttribute('href', SETLIST.url)

        // 이전·다음 단추와 방향키도 네 탭을 돎
        await events.click(features.getByRole('button', { name: '다음 기능: 기록' }))
        expect(features.getByRole('tab', { name: '기록' })).toHaveAttribute('aria-selected', 'true')
        await events.keyboard('{ArrowLeft}')
        expect(features.getByRole('tab', { name: '기록' })).toHaveAttribute('aria-selected', 'true')
        features.getByRole('tab', { name: '기록' }).focus()
        await events.keyboard('{ArrowLeft}')
        expect(features.getByRole('tab', { name: '공연' })).toHaveAttribute('aria-selected', 'true')
    })

    it('디깅 장면은 담기·되돌리기가 순번과 담은 곡 칸에 반영됨', async () => {
        const { events } = renderPage()
        // 첫 화면 아래 장은 따로 받으므로 제목이 보일 때까지 기다림
        expect(await screen.findByRole('heading', { name: /한 장씩 넘기며\s*디깅하세요\./ })).toBeInTheDocument()
        const dig = within(document.getElementById('dig'))

        expect(await dig.findByRole('article', { name: 'Taylor Swift · Cruel Summer' })).toBeInTheDocument()
        expect(dig.getByRole('button', { name: '되돌리기' })).toBeDisabled()

        const live = document.querySelector('#dig [aria-live="polite"]')
        expect(live).toHaveTextContent('')

        await events.click(dig.getByRole('button', { name: '담기' }))
        expect(dig.getByText('2 / 5')).toBeInTheDocument()
        expect(live.textContent).toMatch(/^Taylor Swift · Cruel Summer 담음\. 다음 곡 .+, 2 \/ 5$/)
        expect(within(dig.getByRole('list', { name: '담은 곡' })).getByText('Taylor Swift · Cruel Summer')).toBeInTheDocument()

        await events.click(dig.getByRole('button', { name: '되돌리기' }))
        expect(dig.getByText('1 / 5')).toBeInTheDocument()
        expect(live).toHaveTextContent('되돌렸습니다. Taylor Swift · Cruel Summer, 1 / 5')
    })

    it('취향 찾기 장은 아티스트별 두 사람 별점과 차이를 보이고, 실제 계산식대로 일치율이 88%까지 오름', async () => {
        vi.stubGlobal('IntersectionObserver', VisibleObserver)
        renderPage()
        const table = within(await screen.findByRole('table', { name: 'lowtide님과 같이 평가한 아티스트 5팀' }))
        const taste = within(document.getElementById('taste'))
        expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['아티스트', '나', 'lowtide', '차이'])
        const rows = table.getAllByRole('row').slice(1)
        expect(rows).toHaveLength(5)
        expect(rows[0]).toHaveTextContent('Oasis4.54.50')
        expect(rows[1]).toHaveTextContent('Pink Floyd4.04.50.5')

        expect(taste.getByText('0.3점')).toBeInTheDocument()
        await waitFor(() => expect(taste.getByText('88%')).toBeInTheDocument())
        expect(taste.queryByText(/예시입니다/)).not.toBeInTheDocument()
        expect(taste.getByRole('link', { name: '회원 둘러보기' })).toHaveAttribute('href', '/members')
    })

    it('고른 곡을 순위 조회 없이 바로 그리고, 평가가 없는 곡은 평균을 적지 않음', async () => {
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (url.startsWith('/api/music/ratings')) return Promise.resolve({ data: { songs: [], albums: [] } })
            if (url === '/api/songs/22/ratings') return Promise.resolve({ data: { distribution: [] } })
            return fallback(url, config)
        })
        const { events } = renderPage()

        // 응답이 오기 전에도 아홉 장이 정한 순서대로
        const stage = within(screen.getByRole('group', { name: '인기 곡 커버. 누르면 30초 미리듣기' }))
        const titles = () => stage.getAllByRole('button').map((button) => button.getAttribute('aria-label').split(' · ')[1].replace(/ (30초 미리듣기|\(미리듣기 없음\))$/, ''))
        const heroTitles = LANDING_SONGS.slice(0, 9).map((item) => item.title)
        expect(titles()).toEqual(heroTitles)
        await waitFor(() => expect(stage.getAllByRole('button', { name: /30초 미리듣기$/ })).toHaveLength(9))
        expect(titles()).toEqual(heroTitles)

        // 별점 카드 곡은 평가가 없으면 0점 대신 평균을 숨김
        await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/songs/22/ratings', expect.anything()))
        expect((await screen.findAllByText('아직 평가가 없습니다')).length).toBeGreaterThan(0)
        expect(document.querySelector('.mb-drum')).toBeNull()
        await events.click(screen.getByRole('tab', { name: '리스트' }))
        await events.click(await screen.findByRole('radio', { name: '순위 목록' }))
        expect(screen.queryByText(/· 0명/)).not.toBeInTheDocument()

        const urls = api.get.mock.calls.map(([url]) => url)
        expect(urls.filter((url) => url.startsWith('/api/music/previews/songs?ids='))).toHaveLength(1)
        expect(urls.some((url) => url.startsWith('/api/rankings') || url.startsWith('/api/songs/popular'))).toBe(false)
    })

    it('미리듣기가 빠진 곡의 히어로 자리는 다음 곡으로 채움', async () => {
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url, config) => {
            if (!url.startsWith('/api/music/previews/songs?ids=')) return fallback(url, config)
            return fallback(url, config).then(({ data }) => ({ data: data.filter((item) => item.itunesTrackId !== LANDING_SONGS[0].itunesId) }))
        })
        renderPage()
        const stage = within(screen.getByRole('group', { name: '인기 곡 커버. 누르면 30초 미리듣기' }))
        await waitFor(() => expect(stage.getAllByRole('button', { name: /30초 미리듣기$/ })).toHaveLength(9))
        expect(stage.queryByRole('button', { name: /Don't Look Back in Anger/ })).not.toBeInTheDocument()
        expect(stage.getByRole('button', { name: /Cruel Summer/ })).toBeInTheDocument()
    })

    it('API가 모두 실패해도 커버와 취향 표는 남고, 들을 수 없는 디깅 덱만 조용한 안내로 바뀜', async () => {
        api.get.mockImplementation(() => Promise.reject(new Error('연결 실패')))
        renderPage()

        expect(await screen.findByText('지금은 예시 카드를 불러올 수 없습니다.')).toBeInTheDocument()
        const stage = within(screen.getByRole('group', { name: '인기 곡 커버. 누르면 30초 미리듣기' }))
        const covers = stage.getAllByRole('button')
        expect(covers).toHaveLength(9)
        covers.forEach((cover) => expect(cover).toBeDisabled())

        const dig = within(document.getElementById('dig'))
        expect(dig.queryByText(/\/ 0/)).not.toBeInTheDocument()
        expect(dig.queryByRole('button', { name: '담기' })).not.toBeInTheDocument()
        expect(dig.getByRole('link', { name: '가입하고 디깅 시작하기' })).toHaveAttribute('href', '/signup')
        expect(await screen.findByRole('table', { name: 'lowtide님과 같이 평가한 아티스트 5팀' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: '지금 시작하기' })).toHaveAttribute('href', '/signup')
    })
})
