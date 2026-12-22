import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useApiData } from '../../hooks/useApiData'
import { useArtistPhotos } from '../../hooks/useArtistPhotos'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import { addRecentSearch, readRecentSearches } from '../../utils/recentSearches'
import CommandPalette from './CommandPalette'

vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))
vi.mock('../../hooks/useApiData', () => ({ useApiData: vi.fn() }))
vi.mock('../../hooks/useArtistPhotos', () => ({ useArtistPhotos: vi.fn() }))

const LOADED = { songs: false, albums: false, people: false, lists: false }
const EMPTY = {
    albums: [], songs: [], artists: [], people: [], lists: [], loading: LOADED, stale: false,
    error: false, songsError: false, albumsError: false, peopleError: false, listsError: false,
}

const RESULTS = {
    ...EMPTY,
    albums: [{ key: 'al-1', to: '/albums/1', title: 'Armageddon', sub: 'aespa', cover: null }],
    songs: [
        { key: 's-1', to: '/songs/11', title: 'Supernova', artist: 'aespa', cover: null },
        { key: 's-2', to: '/songs/12', title: 'Whiplash', artist: 'aespa', cover: null },
    ],
    artists: ['aespa'],
    people: [{ id: 5, username: 'aespa_fan', reviewCount: 12, followerCount: 3 }],
}

const POPULAR = [
    { id: 18, itunesTrackId: 945578427, title: "Can't Stop", artist: 'Red Hot Chili Peppers', imageUrl: null },
    { id: 31, itunesTrackId: 1065973699, title: 'Yellow', artist: 'Coldplay', imageUrl: null },
]

const results = (overrides = {}) => useSearchResults.mockReturnValue({ ...RESULTS, ...overrides })
const input = () => screen.getByRole('combobox')
// 토스트 자리와 구분되는 검색 창 안의 안내
const announcement = () => within(screen.getByRole('dialog')).getByRole('status')
const activeOption = () => document.getElementById(input().getAttribute('aria-activedescendant'))

// jsdom은 미디어 쿼리를 계산하지 않아 그 폭에서 숨는 규칙만 직접 넣어 접근 이름 확인
const atWidth = (narrow) => {
    const style = document.createElement('style')
    style.textContent = `.${CSS.escape(narrow ? 'hidden' : 'md:[@media(hover:hover)]:hidden')} { display: none; }`
    document.head.appendChild(style)
    return () => style.remove()
}

describe('CommandPalette', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
        useApiData.mockReset()
        useApiData.mockReturnValue({ data: null, state: 'error' })
        useArtistPhotos.mockReset()
        useArtistPhotos.mockReturnValue(new Map())
    })

    it('입력하면 곡·아티스트·앨범·회원 묶음으로 보여 주고 회원 전체 보기 행을 둠', async () => {
        results()
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), 'aespa')

        const listbox = screen.getByRole('listbox', { name: '전체 검색 결과' })
        expect(within(within(listbox).getByRole('group', { name: '앨범' })).getAllByRole('option')).toHaveLength(1)
        expect(within(within(listbox).getByRole('group', { name: '곡' })).getAllByRole('option')).toHaveLength(2)
        expect(within(listbox).getByRole('group', { name: '아티스트' })).toBeInTheDocument()
        const people = within(listbox).getByRole('group', { name: '회원' })
        expect(within(people).getByRole('option', { name: /aespa_fan/ })).toBeInTheDocument()
        expect(screen.getByRole('option', { name: '‘aespa’ 회원 모두 보기' })).toBeInTheDocument()
        expect(screen.getByRole('option', { name: '‘aespa’ 음악 검색 결과 보기' })).toBeInTheDocument()
    })

    it('입력 행의 초점 고리는 Tab으로 옮겨 다닐 때만 켜지고 다시 누르면 꺼짐', async () => {
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        const dialog = screen.getByRole('dialog')

        expect(input()).toHaveFocus()
        await events.keyboard('a{ArrowDown}')
        expect(dialog).not.toHaveAttribute('data-tabbing')

        await events.tab()
        expect(dialog).toHaveAttribute('data-tabbing')
        expect(dialog).not.toHaveAttribute('data-pointer-focus')

        await events.click(input())
        expect(dialog).not.toHaveAttribute('data-tabbing')
        expect(dialog).toHaveAttribute('data-pointer-focus')
    })

    it('방향키로 활성 행을 옮기고 Enter로 그 화면에 가며 최근 검색에 남김', async () => {
        results()
        const onClose = vi.fn()
        const { events, getLocation } = renderWithProviders(<CommandPalette onClose={onClose} />)

        await events.type(input(), 'aespa')
        expect(activeOption()).toHaveTextContent('Supernova')
        await events.keyboard('{ArrowDown}{ArrowDown}')
        expect(activeOption().id).toBe('palette-option-a-aespa')
        await events.keyboard('{ArrowUp}')
        expect(activeOption()).toHaveTextContent('Whiplash')

        await events.keyboard('{Enter}')

        expect(getLocation().pathname).toBe('/songs/12')
        expect(readRecentSearches()).toEqual(['aespa'])
        expect(onClose).toHaveBeenCalled()
    })

    it('결과가 입력보다 늦으면 Enter는 낡은 행 대신 전체 결과로 감', async () => {
        results({ stale: true })
        const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), 'aespa')
        await events.keyboard('{Enter}')

        expect(getLocation().pathname).toBe('/songs')
        expect(getLocation().search).toBe('?q=aespa&type=song')
    })

    it('빈 입력에서는 최근 검색을 보이고 Delete로 활성 항목을 지움', async () => {
        addRecentSearch('iu')
        addRecentSearch('newjeans')
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        const recents = screen.getByRole('listbox', { name: '최근 검색' })
        expect(within(recents).getAllByRole('option').map((option) => option.textContent)).toEqual(['newjeans', 'iu'])

        input().focus()
        await events.keyboard('{Delete}')

        expect(within(screen.getByRole('listbox', { name: '최근 검색' })).getAllByRole('option')).toHaveLength(1)
        expect(readRecentSearches()).toEqual(['iu'])
    })

    it('최근 검색 지우기 단추는 listbox 밖에 두어 목록에는 option만 남김', async () => {
        addRecentSearch('iu')
        addRecentSearch('newjeans')
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        const recents = screen.getByRole('listbox', { name: '최근 검색' })
        expect(within(recents).queryAllByRole('button')).toHaveLength(0)
        expect(within(recents).queryByRole('group')).toBeNull()
        expect(Array.from(recents.children).every((child) => child.getAttribute('role') === 'option')).toBe(true)

        const remove = screen.getByRole('button', { name: '최근 검색 newjeans 지우기' })
        expect(recents.contains(remove)).toBe(false)
        await events.click(remove)

        expect(within(screen.getByRole('listbox', { name: '최근 검색' })).getAllByRole('option').map((option) => option.textContent)).toEqual(['iu'])
        expect(readRecentSearches()).toEqual(['iu'])
    })

    it('닫기 단추는 지우기(X)와 달리 글자로 보이고, 이름은 좁은 화면 "취소"·넓은 화면 "Esc 검색 닫기"이며 가로 44px 이상', async () => {
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        await events.type(input(), 'iu')

        const close = screen.getByRole('button', { name: /검색 닫기/ })
        expect(close).not.toHaveAttribute('aria-label')
        expect(close).toHaveClass('h-11', 'min-w-11')
        expect(close.querySelector('svg')).toBeNull()
        expect(screen.getByRole('button', { name: '입력 지우기' }).querySelector('svg')).not.toBeNull()

        const restoreNarrow = atWidth(true)
        expect(screen.getByRole('button', { name: '취소' })).toBe(close)
        restoreNarrow()

        const restoreWide = atWidth(false)
        expect(screen.getByRole('button', { name: 'Esc 검색 닫기' })).toBe(close)
        restoreWide()
    })

    it('입력칸 자체 외곽선 대신 입력 행 안쪽에 코발트 포커스 고리', () => {
        renderWithProviders(<CommandPalette onClose={() => {}} />)

        expect(input()).toHaveClass('focus-visible:outline-none')
        expect(input().parentElement).toHaveClass(
            '[[data-tabbing]_&:has(input:focus-visible)]:outline',
            '[[data-tabbing]_&:has(input:focus-visible)]:outline-2',
            '[[data-tabbing]_&:has(input:focus-visible)]:outline-offset-[-2px]',
            '[[data-tabbing]_&:has(input:focus-visible)]:outline-mb-accent',
        )
    })

    it('목록에 선택지가 있을 때만 펼침으로 알리고, 하단 이동 행은 이름 있는 묶음에 둠', async () => {
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        const listbox = document.getElementById(input().getAttribute('aria-controls'))

        expect(listbox).toHaveAttribute('role', 'listbox')
        expect(input()).toHaveAttribute('aria-expanded', 'false')
        expect(input()).not.toHaveAttribute('aria-activedescendant')

        await events.type(input(), 'zzz')

        // 전체 탭은 결과가 0건이어도 음악 검색 결과로 가는 행이 남아 펼침
        expect(input()).toHaveAttribute('aria-expanded', 'true')
        const footer = within(listbox).getByRole('group', { name: '더 보기' })
        expect(within(footer).getByRole('option', { name: '‘zzz’ 음악 검색 결과 보기' })).toBe(activeOption())

        await events.click(screen.getByRole('tab', { name: /^회원/ }))

        expect(input()).toHaveAttribute('aria-expanded', 'false')
        expect(input()).not.toHaveAttribute('aria-activedescendant')
        expect(within(listbox).queryAllByRole('option')).toHaveLength(0)
        expect(document.getElementById(input().getAttribute('aria-controls'))).toBe(listbox)
    })

    it('검색이 실패하면 다시 시도로 같은 검색어를 다시 요청하고 초점은 입력칸으로', async () => {
        const retry = vi.fn()
        useSearchResults.mockReturnValue({ ...EMPTY, error: true, retry })
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), 'aespa')
        expect(screen.getByRole('alert')).toHaveTextContent('검색하지 못했습니다.')
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(retry).toHaveBeenCalledTimes(1)
        expect(input()).toHaveFocus()
    })

    it('회원 검색만 실패한 회원 탭에서도 다시 시도를 둠', async () => {
        const retry = vi.fn()
        results({ peopleError: true, people: [], retry })
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), 'aespa')
        await events.click(screen.getByRole('tab', { name: '회원' }))
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(retry).toHaveBeenCalledTimes(1)
    })

    it('검색어와 이름이 같은 아티스트는 맨 위 한 줄로 올리고 아래 묶음에서는 빼며, 안내 순서도 보이는 순서와 같음', async () => {
        results({ query: 'A E-spa', artists: ['NCT', 'aespa'] })
        const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), 'A E-spa')

        const listbox = screen.getByRole('listbox', { name: '전체 검색 결과' })
        expect(within(listbox).getAllByRole('group').map((group) => document.getElementById(group.getAttribute('aria-labelledby'))?.textContent ?? group.getAttribute('aria-label')))
            .toEqual(['아티스트', '곡', '다른 아티스트', '앨범', '회원', '더 보기'])
        expect(within(listbox).getAllByRole('option', { name: 'aespa' })).toHaveLength(1)
        expect(activeOption()).toBe(within(within(listbox).getByRole('group', { name: '아티스트' })).getByRole('option', { name: 'aespa' }))
        expect(announcement()).toHaveTextContent('전체 탭: 아티스트 1명, 곡 2개, 다른 아티스트 1명, 앨범 1개, 회원 1명')

        await events.keyboard('{ArrowDown}')
        expect(activeOption()).toHaveTextContent('Supernova')
        await events.keyboard('{ArrowUp}{Enter}')
        expect(getLocation().pathname).toBe('/artists/aespa')
    })

    it('아티스트 묶음에 없어도 보이는 곡의 아티스트와 이름이 같으면 올리고, 회원 탭에는 올리지 않음', async () => {
        results({ query: 'aespa', artists: ['Nirvana', 'Queen'] })
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), 'aespa')
        expect(activeOption()).toHaveTextContent('aespa')
        expect(within(screen.getByRole('group', { name: '다른 아티스트' })).getAllByRole('option')).toHaveLength(2)

        await events.click(screen.getByRole('tab', { name: /^회원/ }))
        expect(screen.queryByRole('option', { name: 'aespa' })).toBeNull()
    })

    it('한글 별칭으로 찾은 아티스트를 맨 위에 올리고 iTunes ID를 붙여 이동하며, 아래 묶음의 같은 이름은 뺌', async () => {
        results({ query: '에스파', namedArtist: { name: 'aespa', itunesArtistId: 1540251304 }, artists: ['aespa', 'NCT'] })
        const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), '에스파')

        expect(activeOption()).toBe(within(screen.getByRole('group', { name: '아티스트' })).getByRole('option', { name: 'aespa' }))
        expect(within(screen.getByRole('group', { name: '다른 아티스트' })).getAllByRole('option').map((option) => option.textContent))
            .toEqual([expect.stringContaining('NCT')])

        await events.keyboard('{Enter}')
        expect(`${getLocation().pathname}${getLocation().search}`).toBe('/artists/aespa?id=1540251304')
    })

    it('아티스트 줄은 곡에 적힌 번호로 사진을 받아 보이고, 사진이 없으면 첫 글자. 주소에도 같은 번호를 붙임', async () => {
        useArtistPhotos.mockReturnValue(new Map([[7, { source: 'FANART', url: 'https://assets.fanart.tv/fanart/a.jpg' }], [8, null]]))
        results({
            query: 'aespa',
            songs: [
                { key: 's-1', to: '/songs/11', title: 'Supernova', artist: 'aespa', artistId: 7, cover: null },
                { key: 's-2', to: '/songs/12', title: 'Kick It', artist: 'NCT', artistId: 8, cover: null },
            ],
            artists: ['aespa', 'NCT'],
        })
        const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        await events.type(input(), 'aespa')

        expect(useArtistPhotos).toHaveBeenLastCalledWith([7, 8])
        const match = screen.getByRole('option', { name: 'aespa' })
        expect(match.querySelector('img')).toHaveAttribute('src', 'https://assets.fanart.tv/preview/a.jpg')
        const other = screen.getByRole('option', { name: 'NCT' })
        expect(other.querySelector('img')).toBeNull()
        expect(other.querySelector('[data-initial="N"]')).not.toBeNull()

        await events.keyboard('{Enter}')
        expect(`${getLocation().pathname}${getLocation().search}`).toBe('/artists/aespa?id=7')
    })

    it('찾은 곡에 이름이 같은 아티스트가 있으면 별칭으로 찾은 다른 아티스트보다 먼저', async () => {
        results({
            query: '조지',
            namedArtist: { name: 'Joji', itunesArtistId: 2 },
            songs: [{ key: 's-1', to: '/songs/1', title: 'Boat', artist: '조지', cover: null }],
            artists: ['조지'],
        })
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)

        await events.type(input(), '조지')

        expect(activeOption()).toHaveTextContent('조지')
        expect(screen.queryByRole('option', { name: 'Joji' })).toBeNull()
    })

    it('이름 일부만 같거나 새 검색어의 결과가 아직 오지 않았으면 아티스트를 올리지 않음', async () => {
        results({ query: 'aesp', stale: true })
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        await events.type(input(), 'aespa')

        expect(activeOption()).toHaveTextContent('Supernova')
        expect(screen.getByRole('group', { name: '곡' }).compareDocumentPosition(screen.getByRole('group', { name: '아티스트' })))
            .toBe(Node.DOCUMENT_POSITION_FOLLOWING)

        // 새 결과가 도착하면 그때 올림
        results({ query: 'aespa!' })
        await events.type(input(), '!')
        expect(activeOption()).toHaveTextContent('aespa')
    })

    describe('검색어와 제목이 같은 곡·앨범', () => {
        const KARMA = {
            query: 'karma police',
            albums: [
                { key: 'c1', to: '/albums/1', title: 'Karma Police - EP', sub: 'Radiohead · 1997', cover: null, raw: { reviewCount: 0 } },
                { key: 'c2', to: '/albums/2', title: 'Karma Police (feat. Lissie) - Single', sub: 'AG · 2023', cover: null, raw: {} },
            ],
            songs: [
                { key: 't1', to: '/songs/1', lead: true, state: { track: {} }, title: 'Karma Police', artist: 'Pierce the Veil', cover: null, raw: { reviewCount: 0 } },
                { key: 's2', to: '/songs/2', title: 'Karma Police', artist: 'Radiohead', cover: null, raw: { reviewCount: 5 } },
                { key: 't3', to: '/songs/3', state: { track: {} }, title: 'Karma Police (Live)', artist: 'Radiohead', cover: null, raw: {} },
            ],
            artists: ['Pierce the Veil', 'Radiohead'],
            people: [],
        }
        const groupNames = () => within(screen.getByRole('listbox')).getAllByRole('group')
            .map((group) => document.getElementById(group.getAttribute('aria-labelledby'))?.textContent ?? group.getAttribute('aria-label'))
        const best = () => within(screen.getByRole('group', { name: '가장 잘 맞는 결과' })).getAllByRole('option')
        const search = async (overrides, text = overrides.query) => {
            results(overrides)
            const view = renderWithProviders(<CommandPalette onClose={() => {}} />)
            await view.events.type(input(), text)
            return view
        }

        it('평가가 가장 많은 하나를 맨 위에 올리고 아래 묶음에서는 빼며, 순서·개수·안내·방향키가 이어짐', async () => {
            const { events, getLocation } = await search(KARMA, 'Karma-Police')

            expect(groupNames()).toEqual(['가장 잘 맞는 결과', '곡', '아티스트', '앨범', '더 보기'])
            expect(best().map((option) => option.textContent)).toEqual(['Karma Police곡 · Radiohead'])
            expect(within(screen.getByRole('group', { name: '곡' })).getAllByRole('option').map((option) => option.textContent))
                .toEqual(['Karma PolicePierce the Veil', 'Karma Police (Live)Radiohead'])
            expect(activeOption()).toBe(best()[0])
            expect(screen.getByRole('tab', { name: '음악 7' })).toBeInTheDocument()
            expect(announcement()).toHaveTextContent('전체 탭: 가장 잘 맞는 결과 1개, 곡 2개, 아티스트 2명, 앨범 2개')

            await events.keyboard('{ArrowDown}')
            expect(activeOption()).toHaveTextContent('Pierce the Veil')
            await events.keyboard('{ArrowUp}{Enter}')
            expect(getLocation().pathname).toBe('/songs/2')
        })

        it('앨범은 이름 끝의 형태 표시를 떼고 비교하고, 평가가 곡보다 많으면 앨범을 올림', async () => {
            await search({ ...KARMA, albums: [{ ...KARMA.albums[0], raw: { reviewCount: 6 } }, KARMA.albums[1]] })

            expect(best().map((option) => option.textContent)).toEqual(['Karma Police - EP앨범 · Radiohead · 1997'])
            expect(within(screen.getByRole('group', { name: '앨범' })).getAllByRole('option')).toHaveLength(1)
            expect(within(screen.getByRole('group', { name: '곡' })).getAllByRole('option')).toHaveLength(3)
        })

        it('평가 수가 같으면 곡이 먼저이고, 곡 검색 맨 앞이 다른 제목이면 앨범 검색 맨 앞의 같은 제목을 올림', async () => {
            const { unmount } = await search({ ...KARMA, songs: [KARMA.songs[0], KARMA.songs[2]] })
            expect(best()[0]).toHaveTextContent('Karma Police곡 · Pierce the Veil')
            unmount()

            await search({
                ...KARMA,
                query: 'ok computer',
                albums: [{ key: 'c3', to: '/albums/3', title: 'OK Computer', sub: 'Radiohead · 1997', cover: null, raw: { reviewCount: 0 } }],
                songs: [
                    { ...KARMA.songs[2], key: 't4', lead: true, title: 'Let Down' },
                    { ...KARMA.songs[2], key: 't5', title: 'Ok Computer', artist: 'Lemaitre' },
                ],
            })
            expect(best()[0]).toHaveTextContent('OK Computer앨범 · Radiohead · 1997')
            expect(screen.queryByRole('group', { name: '앨범' })).toBeNull()
        })

        it('평가가 없는 곡·앨범은 iTunes 검색 맨 앞이 아니면 올리지 않아 첫 줄과 Enter가 곡 묶음 그대로', async () => {
            const night = {
                ...KARMA,
                query: '밤편지',
                albums: [
                    { ...KARMA.albums[0], title: 'Through the Night - Single', sub: 'IU · 2017' },
                    { ...KARMA.albums[1], title: '밤편지 - Single', sub: 'EL · 2021' },
                ],
                songs: [
                    { ...KARMA.songs[0], key: 't6', title: 'Through the Night', artist: 'IU' },
                    { ...KARMA.songs[0], key: 't7', to: '/songs/7', lead: undefined, title: '밤편지', artist: '피아노 가이' },
                ],
            }
            const { events, getLocation, unmount } = await search(night)
            expect(groupNames()).toEqual(['곡', '아티스트', '앨범', '더 보기'])
            expect(activeOption()).toHaveTextContent('Through the NightIU')
            await events.keyboard('{Enter}')
            expect(getLocation().pathname).toBe('/songs/1')
            unmount()

            // 평가가 하나라도 있으면 맨 앞이 아니어도 올림
            await search({ ...night, songs: [night.songs[0], { ...night.songs[1], raw: { reviewCount: 1 } }] })
            expect(best().map((option) => option.textContent)).toEqual(['밤편지곡 · 피아노 가이'])
        })

        it('서비스에 있는 곡도 평가가 없으면 iTunes 검색 맨 앞과 같은 곡일 때만 올림', async () => {
            const own = { ...KARMA.songs[1], raw: { reviewCount: 0 } }
            const others = [{ ...KARMA.songs[0], lead: undefined }, KARMA.songs[2]]
            const { unmount } = await search({ ...KARMA, albums: [KARMA.albums[1]], songs: [{ ...own, lead: true }, ...others] })
            expect(best().map((option) => option.textContent)).toEqual(['Karma Police곡 · Radiohead'])
            unmount()

            await search({ ...KARMA, albums: [KARMA.albums[1]], songs: [own, others[0], { ...others[1], lead: true }] })
            expect(groupNames()).toEqual(['곡', '아티스트', '앨범', '더 보기'])
        })

        it('이름이 같은 아티스트가 있거나 제목이 일부만 같으면 올리지 않고, 새 결과가 오기 전의 입력과는 비교하지 않음', async () => {
            const { unmount } = await search({ ...KARMA, artists: ['Karma Police'] })
            expect(groupNames()).toEqual(['아티스트', '곡', '앨범', '더 보기'])
            unmount()

            await search({ ...KARMA, query: 'karma', stale: true }, 'karma police')
            expect(groupNames()).toEqual(['곡', '아티스트', '앨범', '더 보기'])
            expect(activeOption()).toHaveTextContent('Pierce the Veil')
        })

        it('음악 탭에서도 올리고 회원 탭에서는 올리지 않음', async () => {
            const { events } = await search(KARMA)

            await events.click(screen.getByRole('tab', { name: /^음악/ }))
            expect(best()).toHaveLength(1)
            await events.click(screen.getByRole('tab', { name: /^회원/ }))
            expect(screen.queryByRole('group', { name: '가장 잘 맞는 결과' })).toBeNull()
        })
    })

    describe('묶음이 차례로 도착할 때', () => {
        const LOADING = { songs: true, albums: true, people: true, lists: true }
        const names = () => within(screen.getByRole('listbox')).getAllByRole('group')
            .map((group) => document.getElementById(group.getAttribute('aria-labelledby'))?.textContent ?? group.getAttribute('aria-label'))

        it('이름이 같은 아티스트를 먼저 보이고, 먼저 온 묶음도 앞 묶음이 올 때까지 숨김. 다 올 때까지 검색 중으로 알림', async () => {
            results({ query: '에스파', namedArtist: { name: 'aespa', itunesArtistId: 1 }, songs: [], artists: [], loading: { ...LOADING, people: false } })
            const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)
            await events.type(input(), '에스파')

            expect(names()).toEqual(['아티스트', '더 보기'])
            expect(announcement()).toHaveTextContent('검색 중입니다')
            expect(screen.getByRole('listbox')).toHaveAttribute('aria-busy', 'true')
            expect(screen.queryByText(/없습니다/)).toBeNull()

            // 회원 탭은 앞 묶음이 없어 바로 보임
            await events.click(screen.getByRole('tab', { name: /^회원/ }))
            expect(names()).toEqual(['회원', '더 보기'])
            await events.click(screen.getByRole('tab', { name: '전체' }))

            await events.keyboard('{Enter}')
            expect(getLocation().pathname).toBe('/artists/aespa')
        })

        it('곡이 오면 앨범을 기다리지 않고 보이고, 앨범이 늦으면 회원도 함께 기다림', async () => {
            results({ query: 'aespa', loading: { ...LOADED, albums: true } })
            const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
            await events.type(input(), 'aespa')

            expect(names()).toEqual(['아티스트', '곡', '더 보기'])
            expect(within(screen.getByRole('tab', { name: /^음악/ })).getByText('4')).toHaveClass('invisible')

            results({ query: 'aespa!' })
            await events.type(input(), '!')
            expect(names()).toEqual(['아티스트', '곡', '앨범', '회원', '더 보기'])
            expect(announcement()).toHaveTextContent('전체 탭: 아티스트 1명')
        })

        it('뒤 묶음이 늦게 와도 활성 행으로 화면을 되돌리지 않고, 방향키로 옮기면 따라감', async () => {
            const follow = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
            results({ query: 'aespa', loading: { ...LOADED, people: true } })
            const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
            await events.type(input(), 'aespa')
            follow.mockClear()

            // 띄어쓰기는 검색어가 같아 다시 그리기만 함
            results({ query: 'aespa' })
            await events.type(input(), ' ')
            expect(names()).toContain('회원')
            expect(follow).not.toHaveBeenCalled()

            await events.keyboard('{ArrowDown}')
            expect(follow).toHaveBeenCalledTimes(1)
            follow.mockRestore()
        })
    })

    it('iTunes 곡·앨범 검색만 실패하면 무엇이 빠졌는지 알리고 다시 시도를 두며, 회원 탭에는 보이지 않음', async () => {
        const retry = vi.fn()
        results({ query: 'aespa', songsError: true, albumsError: true, albums: [], retry })
        const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        await events.type(input(), 'aespa')

        expect(screen.getByRole('alert')).toHaveTextContent('일부 곡과 앨범을 불러오지 못했습니다.')
        expect(screen.getByRole('option', { name: /Supernova/ })).toBeInTheDocument()
        expect(screen.getByRole('tab', { name: '음악' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '다시 시도' }))
        expect(retry).toHaveBeenCalledTimes(1)

        await events.click(screen.getByRole('tab', { name: /^회원/ }))
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('음악 탭도 회원·리스트처럼 개수를 보이고 10개가 넘으면 10+, 전체 탭은 숫자 없음', async () => {
        results({ query: 'aespa' })
        const { events, unmount } = renderWithProviders(<CommandPalette onClose={() => {}} />)
        await events.type(input(), 'aespa')

        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['전체', '음악 4', '회원 1', '리스트 0'])
        unmount()

        const songs = Array.from({ length: 12 }, (_, index) => ({ key: `s-${index}`, to: `/songs/${index}`, title: `곡 ${index}`, artist: 'aespa', cover: null }))
        results({ query: 'aespa', songs })
        const next = renderWithProviders(<CommandPalette onClose={() => {}} />)
        await next.events.type(input(), 'aespa')
        expect(screen.getByRole('tab', { name: '음악 10+' })).toBeInTheDocument()
    })

    describe('최근 검색이 없는 첫 화면', () => {
        it('추천 곡과 디깅을 두고 방향키·Enter로 고르며, 최근 검색에는 남기지 않음', async () => {
            useApiData.mockReturnValue({ data: { kind: 'RECOMMENDED', songs: POPULAR }, state: 'ready' })
            const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)

            expect(useApiData).toHaveBeenLastCalledWith('/api/songs/featured?size=4')
            const listbox = screen.getByRole('listbox', { name: 'Wavespace 추천 곡과 디깅' })
            expect(within(within(listbox).getByRole('group', { name: 'Wavespace 추천 곡' })).getAllByRole('option')).toHaveLength(2)
            expect(screen.queryByText(/입력하세요/)).toBeNull()
            expect(announcement()).toHaveTextContent('전체 탭: Wavespace 추천 곡 2개')
            expect(input()).toHaveAttribute('aria-expanded', 'true')
            expect(activeOption()).toHaveTextContent("Can't Stop")

            // 최근 검색이 아닌 줄에서는 Delete가 아무 일도 하지 않음
            await events.keyboard('{Delete}{ArrowDown}')
            expect(activeOption()).toHaveTextContent('Yellow')
            await events.keyboard('{Enter}')

            expect(getLocation().pathname).toBe('/songs/1065973699')
            expect(readRecentSearches()).toEqual([])
        })

        it('디깅 줄은 디깅 화면으로 가고, 회원·리스트 탭은 안내 문구 그대로', async () => {
            useApiData.mockReturnValue({ data: { kind: 'RECOMMENDED', songs: POPULAR }, state: 'ready' })
            const { events, getLocation } = renderWithProviders(<CommandPalette onClose={() => {}} />)

            await events.click(screen.getByRole('tab', { name: '회원' }))
            expect(screen.getByText('회원 사용자 이름을 입력하세요')).toBeInTheDocument()
            expect(screen.queryAllByRole('option')).toHaveLength(0)
            await events.click(screen.getByRole('tab', { name: '리스트' }))
            expect(screen.getByText('리스트 제목을 입력하세요')).toBeInTheDocument()

            await events.click(screen.getByRole('tab', { name: '음악' }))
            await events.click(screen.getByRole('option', { name: /^디깅/ }))
            expect(getLocation().pathname).toBe('/dig')
        })

        it('받는 동안은 자리만 잡음', () => {
            useApiData.mockReturnValue({ data: null, state: 'loading' })
            renderWithProviders(<CommandPalette onClose={() => {}} />)

            expect(screen.queryByText(/입력하세요/)).toBeNull()
            expect(screen.queryAllByRole('option')).toHaveLength(0)
            expect(input()).toHaveAttribute('aria-expanded', 'false')
        })

        it.each([
            ['실패하면', { data: null, state: 'error' }],
            ['비어 있으면', { data: { kind: 'RECOMMENDED', songs: [] }, state: 'ready' }],
        ])('%s 안내 문구로 돌아감', (_, popular) => {
            useApiData.mockReturnValue(popular)
            renderWithProviders(<CommandPalette onClose={() => {}} />)

            expect(screen.getByText('곡, 아티스트, 앨범, 회원, 리스트 이름을 입력하세요')).toBeInTheDocument()
            expect(screen.queryAllByRole('option')).toHaveLength(0)
        })

        it('최근 검색이 있으면 추천 곡을 요청하지 않고, 모두 지우면 그때 요청', async () => {
            addRecentSearch('iu')
            useApiData.mockReturnValue({ data: null, state: 'loading' })
            const { events } = renderWithProviders(<CommandPalette onClose={() => {}} />)
            expect(useApiData.mock.calls.every(([url]) => url === null)).toBe(true)
            expect(screen.getByRole('listbox', { name: '최근 검색' })).toBeInTheDocument()

            await events.click(screen.getByRole('button', { name: '최근 검색 iu 지우기' }))
            expect(useApiData).toHaveBeenLastCalledWith('/api/songs/featured?size=4')
        })
    })
})
