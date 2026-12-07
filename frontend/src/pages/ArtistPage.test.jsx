import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ArtistPage from './ArtistPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn(), post: vi.fn() } }))

const PREVIEW = { itunesTrackId: 501, title: '대표곡', artist: '가수', imageUrl: null, previewUrl: 'https://example.test/p.m4a' }
const distribution = [{ rating: 4, count: 2 }]

// 주소별 가짜 응답. 끝부분(아티스트 API) 또는 앞부분(미리듣기 API)으로 찾음
function mockApi(overrides = {}) {
    const routes = {
        '/top-tracks': { data: [] },
        '/albums': { data: [{ collectionId: 9, collectionName: '첫 앨범', releaseDate: '2015-03-01' }] },
        '/profile': { data: { itunesArtistId: 123, imageStatus: 'NONE' } },
        '/concerts': { data: [] },
        '/ratings': { data: { reviewCount: 2, averageRating: 4, distribution, myReview: null } },
        '/reviews': { data: { content: [], last: true } },
        '/status': { data: { listenLater: false } },
        '/api/users/me/lists': { data: [] },
        '/api/music/previews/artists': { status: 200, data: PREVIEW },
        '/similar': { data: { status: 'NONE', items: [] } },
        ...overrides,
    }
    api.get.mockImplementation((url) => {
        const path = url.split('?')[0]
        const key = Object.keys(routes).find((suffix) => path.endsWith(suffix) || path.startsWith(suffix))
        if (!key) return Promise.reject(new Error(`unexpected ${url}`))
        return Promise.resolve(routes[key])
    })
}

// 미리듣기 조회 결과가 모듈 안에 캐시되므로 테스트마다 다른 아티스트 이름 사용
const renderArtist = (name, options = {}) =>
    renderWithProviders(<ArtistPage />, { route: `/artists/${encodeURIComponent(name)}`, path: '/artists/:artistName', ...options })

const actions = async () => within((await screen.findByRole('button', { name: /링크 복사/ })).closest('ul'))

describe('ArtistPage 사이드', () => {
    const originalShare = navigator.share

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
    })

    afterEach(() => {
        navigator.share = originalShare
    })

    it('상호작용 목록·Apple Music 배지·평점 분포를 보이고 사이드를 고정하지 않음', async () => {
        mockApi()
        renderArtist('가수 하나')

        const list = await actions()
        // 아티스트 ID·미리듣기 조회가 끝나기 전에는 같은 이름의 비활성 버튼이 먼저 그려지므로 활성화까지 대기
        await waitFor(() => expect(list.getByRole('button', { name: '로그인하고 평가하기' })).toBeEnabled())
        await waitFor(() => expect(list.getByRole('button', { name: '대표곡 미리듣기' })).toBeEnabled())
        expect(screen.getByRole('link', { name: 'Apple Music에서 듣기' })).toHaveAttribute('href', 'https://music.apple.com/kr/artist/123')
        expect(await screen.findByRole('list', { name: /평점 분포/ })).toBeInTheDocument()
        expect(screen.getByText('첫 발매')).toBeInTheDocument()
        expect(screen.getByRole('complementary').className).not.toContain('sticky')
        // Apple Music 배지와 미리듣기 출처는 정보 카드 맨 아래, 곡 평가 통계 줄은 없음
        const infoCard = screen.getByRole('region', { name: '정보' })
        expect(within(infoCard).getByRole('link', { name: 'Apple Music에서 듣기' })).toBeInTheDocument()
        expect(within(infoCard).getByText('미리듣기 제공: iTunes')).toBeInTheDocument()
        expect(screen.queryByText('이 아티스트의 곡 찾기')).toBeNull()
    })

    it('비로그인으로 리뷰 쓰기를 누르면 로그인 화면으로 보내고 돌아올 위치를 남김', async () => {
        mockApi()
        const { events, getLocation } = renderArtist('가수 둘')

        await events.click((await actions()).getByRole('button', { name: '로그인하고 평가하기' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from.pathname).toBe(`/artists/${encodeURIComponent('가수 둘')}`)
    })

    it('로그인 사용자는 내 평가가 있으면 내 평가 수정', async () => {
        mockApi({ '/ratings': { data: { reviewCount: 1, averageRating: 4, distribution, myReview: { id: 7, rating: 4 } } } })
        renderArtist('가수 셋', { user: { username: 'me' } })

        const list = await actions()
        await waitFor(() => expect(list.getByRole('button', { name: '내 평가 수정' })).toBeEnabled())
    })

    it('아티스트 ID를 확인하지 못하면 리뷰를 막고 안내하며 배지와 분포를 숨김', async () => {
        mockApi({ '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } } })
        renderArtist('가수 넷')

        expect(await screen.findByText('아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.')).toBeInTheDocument()
        const list = await actions()
        expect(list.getByRole('button', { name: '로그인하고 평가하기' })).toBeDisabled()
        expect(list.getByRole('button', { name: '나중에 듣기' })).toBeDisabled()
        expect(list.getByRole('button', { name: '리스트에 추가' })).toBeDisabled()
        expect(screen.queryByRole('link', { name: 'Apple Music에서 듣기' })).toBeNull()
        expect(screen.queryByRole('list', { name: /평점 분포/ })).toBeNull()
    })

    it('미리듣기가 없으면(204) 비활성 항목으로 알림', async () => {
        mockApi({ '/api/music/previews/artists': { status: 204, data: '' } })
        renderArtist('가수 다섯')

        expect(await (await actions()).findByRole('button', { name: '미리듣기 없음' })).toBeDisabled()
    })

    it('공유를 지원하지 않으면 공유 항목을 그리지 않고, 지원하면 ID가 든 주소로 공유', async () => {
        delete navigator.share
        mockApi()
        const { unmount } = renderArtist('가수 여섯')
        expect((await actions()).queryByRole('button', { name: '공유' })).toBeNull()
        unmount()

        navigator.share = vi.fn().mockResolvedValue(undefined)
        const { events } = renderArtist('가수 일곱')
        await events.click((await actions()).getByRole('button', { name: '공유' }))

        expect(navigator.share).toHaveBeenCalledWith({
            title: '가수 일곱',
            url: `${window.location.origin}/artists/${encodeURIComponent('가수 일곱')}?id=123`,
        })
    })

    it('링크 복사는 ID가 든 주소를 복사하고 복사됨으로 바뀜', async () => {
        mockApi()
        const { events } = renderArtist('가수 여덟')
        // userEvent가 클립보드를 가짜로 바꾸므로 setup 이후에 감시
        const writeText = vi.spyOn(navigator.clipboard, 'writeText')

        await events.click((await actions()).getByRole('button', { name: '링크 복사' }))

        expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/artists/${encodeURIComponent('가수 여덟')}?id=123`)
        expect(await screen.findByRole('button', { name: /복사됨/ })).toBeInTheDocument()
    })

    it('홈이 아닌 탭에서는 좁은 화면에서 사이드를 숨김', async () => {
        mockApi()
        renderWithProviders(<ArtistPage />, { route: '/artists/x?tab=albums', path: '/artists/:artistName' })

        await actions()
        expect(screen.getByRole('complementary').className).toContain('hidden lg:block')
    })

    it('로그인 사용자는 나중에 듣기를 담고 풀며 상태가 눌림으로 바뀜', async () => {
        let listenLater = false
        mockApi({ '/status': { get data() { return { listenLater } } } })
        api.put.mockImplementation(() => { listenLater = true; return Promise.resolve({}) })
        api.delete.mockImplementation(() => { listenLater = false; return Promise.resolve({}) })
        const { events } = renderArtist('가수 아홉', { user: { username: 'me' } })

        const list = await actions()
        await events.click(await list.findByRole('button', { name: '나중에 듣기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/listen-later/artist/123')
        const pressed = await list.findByRole('button', { name: '나중에 듣기 해제' })
        expect(pressed).toHaveAttribute('aria-pressed', 'true')
        expect(await screen.findByText('나중에 듣기에 담았습니다')).toBeInTheDocument()

        await events.click(pressed)
        expect(api.delete).toHaveBeenCalledWith('/api/users/me/listen-later/artist/123')
        expect(await list.findByRole('button', { name: '나중에 듣기' })).toHaveAttribute('aria-pressed', 'false')
    })

    it('비로그인으로 나중에 듣기·리스트에 추가를 누르면 로그인 화면으로 보냄', async () => {
        mockApi()
        const { events, getLocation } = renderArtist('가수 열')

        await events.click((await actions()).getByRole('button', { name: '리스트에 추가' }))

        expect(getLocation().pathname).toBe('/login')
        expect(api.get.mock.calls.some(([url]) => url.includes('/status'))).toBe(false)
    })

    it('로그인 사용자가 리스트에 추가를 누르면 아티스트 종류로 내 리스트를 조회하는 대화상자를 엶', async () => {
        mockApi()
        const { events } = renderArtist('가수 열하나', { user: { username: 'me' } })

        await events.click((await actions()).getByRole('button', { name: '리스트에 추가' }))

        expect(await screen.findByRole('dialog')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/users/me/lists', { params: { type: 'ARTIST', itunesId: 123 } })
    })

    it('위키데이터 정보가 있으면 결성·출신·멤버·레이블·웹사이트·SNS·출처 행을 순서대로 보임', async () => {
        const members = Array.from({ length: 8 }, (_, index) => ({ name: `멤버${index + 1}`, itunesArtistId: index === 0 ? 55 : null }))
        mockApi({
            '/profile': {
                data: {
                    itunesArtistId: 123,
                    imageStatus: 'NONE',
                    infoStatus: 'FOUND',
                    info: {
                        wikidataId: 'Q42',
                        kind: 'GROUP',
                        beginDate: '2013-06-01',
                        beginPrecision: 'MONTH',
                        origin: '서울, 대한민국',
                        website: 'https://www.example.com/home',
                        instagram: 'group.official',
                        youtubeChannelId: null,
                        x: 'group_x',
                        members,
                        memberTotal: 8,
                        memberOf: [],
                        labels: ['레이블 하나', '레이블 둘'],
                    },
                },
            },
        })
        renderArtist('가수 열둘')

        const card = await screen.findByRole('region', { name: '정보' })
        const terms = within(card).getAllByRole('term').map((term) => term.textContent)
        expect(terms).toEqual(['결성', '출신', '멤버', '레이블', '첫 발매', '앨범', '웹사이트', 'SNS', '출처'])
        expect(within(card).getByText('2013년 6월')).toBeInTheDocument()
        expect(within(card).getByText('서울, 대한민국')).toBeInTheDocument()
        expect(within(card).getByRole('link', { name: '멤버1' })).toHaveAttribute('href', '/artists/%EB%A9%A4%EB%B2%841?id=55')
        expect(within(card).queryByText(/멤버7/)).toBeNull()
        expect(within(card).getByText(/외 2명/)).toBeInTheDocument()
        expect(within(card).getByText('레이블 하나, 레이블 둘')).toBeInTheDocument()
        expect(within(card).getByRole('link', { name: /example\.com/ })).toHaveAttribute('href', 'https://www.example.com/home')
        expect(within(card).getByRole('link', { name: /Instagram/ })).toHaveAttribute('href', 'https://www.instagram.com/group.official/')
        expect(within(card).getByRole('link', { name: /^X/ })).toHaveAttribute('href', 'https://x.com/group_x')
        expect(within(card).queryByRole('link', { name: /YouTube/ })).toBeNull()
        expect(within(card).getByRole('link', { name: /Wikidata/ })).toHaveAttribute('href', 'https://www.wikidata.org/wiki/Q42')
    })

    it('사람은 출생과 소속 그룹으로 표기하고 위키데이터 정보가 없으면 iTunes 행과 출처만', async () => {
        mockApi({
            '/profile': {
                data: {
                    itunesArtistId: 123,
                    imageStatus: 'NONE',
                    infoStatus: 'FOUND',
                    info: {
                        wikidataId: 'Q7', kind: 'PERSON', beginDate: '1993-05-16', beginPrecision: 'DAY',
                        members: [], memberTotal: 0, memberOf: [{ name: '그룹', itunesArtistId: 9 }], labels: [],
                    },
                },
            },
        })
        const { unmount } = renderArtist('가수 열셋')
        const card = await screen.findByRole('region', { name: '정보' })
        expect(within(card).getByText('출생')).toBeInTheDocument()
        expect(within(card).getByText('1993년 5월 16일')).toBeInTheDocument()
        expect(within(card).getByText('소속 그룹')).toBeInTheDocument()
        unmount()

        mockApi()
        renderArtist('가수 열넷')
        const plain = await screen.findByRole('region', { name: '정보' })
        expect(within(plain).getAllByRole('term').map((term) => term.textContent)).toEqual(['첫 발매', '앨범', '출처'])
        expect(within(plain).getByText('iTunes')).toBeInTheDocument()
    })

    it('비슷한 아티스트는 행 전체 링크로 보이고 평가가 있을 때만 보조 줄, 아래에 ListenBrainz 출처', async () => {
        mockApi({
            '/similar': {
                data: {
                    status: 'FOUND',
                    items: [
                        { itunesArtistId: 31, name: '닮은 가수', image: null, reviewCount: 12, averageRating: 4.25 },
                        { itunesArtistId: 32, name: '조용한 가수', image: null, reviewCount: 0, averageRating: 0 },
                    ],
                },
            },
        })
        renderArtist('가수 열다섯')

        // 넓은 화면 사이드와 좁은 화면 하단에 같은 목록. CSS로 한쪽만 보임
        const sections = await screen.findAllByRole('region', { name: '비슷한 아티스트' })
        expect(sections).toHaveLength(2)
        const section = within(sections[0])
        const rows = await section.findAllByRole('link', { name: /가수/ })
        expect(rows.map((row) => row.getAttribute('href'))).toEqual([
            expect.stringContaining('31'),
            expect.stringContaining('32'),
        ])
        expect(rows[0]).toHaveTextContent('4.3 · 평가 12')
        expect(rows[1]).toHaveTextContent(/^조용한 가수$/)
        const credit = section.getByRole('link', { name: /ListenBrainz/ })
        expect(credit).toHaveAttribute('href', 'https://listenbrainz.org')
        expect(credit).toHaveAttribute('target', '_blank')
        expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/similar'), { params: { artistId: 123 } })
    })

    it('비슷한 아티스트가 없거나 기능이 꺼져 있으면 구역째 숨김', async () => {
        mockApi({ '/similar': { data: { status: 'DISABLED', items: [] } } })
        renderArtist('가수 열여섯')

        await screen.findByRole('region', { name: '정보' })
        await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('/similar'), expect.anything()))
        await waitFor(() => expect(screen.queryByRole('heading', { name: '비슷한 아티스트' })).toBeNull())
    })

    it('아티스트 ID를 확인하지 못하면 비슷한 아티스트를 조회하지 않음', async () => {
        mockApi({ '/profile': { data: { itunesArtistId: null, imageStatus: 'NONE' } } })
        renderArtist('가수 열일곱')

        await screen.findByText('아티스트를 확인하지 못해 리뷰를 쓰거나 담을 수 없습니다.')
        expect(screen.queryByRole('heading', { name: '비슷한 아티스트' })).toBeNull()
        expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/similar'), expect.anything())
    })
})
