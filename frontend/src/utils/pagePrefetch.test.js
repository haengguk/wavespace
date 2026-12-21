import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const loaded = []
const PAGES = {
    BrandLandingPage: 'landing',
    Dashboard: 'dashboard',
    LoginPage: 'login',
    SongsPage: 'songs',
    SongDetailPage: 'song',
    AlbumDetailPage: 'album',
    ArtistPage: 'artist',
    ArtistSongsPage: 'artistSongs',
    ReviewsPage: 'reviews',
    ReviewDetailPage: 'review',
    CommunityPage: 'community',
    PostDetailPage: 'post',
    ListsPage: 'lists',
    ListDetailPage: 'list',
    ListEditorPage: 'listEditor',
    DigPage: 'dig',
    ProfilePage: 'profile',
    UserProfilePage: 'userProfile',
}
vi.mock('./sessionHint', () => ({ expectsSession: vi.fn(() => false) }))

const add = document.addEventListener.bind(document)
let listeners = []
let idle = null

// 받은 화면 기록과 이미 받은 표시를 비우고 새로 시작
const start = async ({ member = false, connection } = {}) => {
    vi.resetModules()
    loaded.length = 0
    // 가짜 화면은 처음 받을 때만 실행되므로 매번 새로 등록해 받은 기록을 남김
    Object.entries(PAGES).forEach(([file, name]) => vi.doMock(`../pages/${file}`, () => {
        loaded.push(name)
        return { default: () => null }
    }))
    const { expectsSession } = await import('./sessionHint')
    expectsSession.mockReturnValue(member)
    vi.stubGlobal('requestIdleCallback', (run) => { idle = run })
    Object.defineProperty(navigator, 'connection', { configurable: true, value: connection })
    vi.spyOn(document, 'addEventListener').mockImplementation((...args) => { listeners.push(args); add(...args) })
    const module = await import('./pagePrefetch')
    module.startPagePrefetch()
    return module
}

const link = (html) => {
    document.body.innerHTML = html
    return document.querySelector('a').firstElementChild ?? document.querySelector('a')
}
const over = (target, type = 'pointerover') => target.dispatchEvent(new Event(type, { bubbles: true }))

describe('화면 코드 미리 받기', () => {
    beforeEach(() => { idle = null })

    afterEach(() => {
        listeners.forEach(([type, handler, options]) => document.removeEventListener(type, handler, options))
        listeners = []
        delete navigator.connection
        document.body.innerHTML = ''
        vi.unstubAllGlobals()
    })

    it('링크에 마우스나 손가락, 초점이 오면 그 화면의 코드를 한 번만 받음', async () => {
        await start()
        const inner = link('<a href="/songs/123?from=home"><span>곡</span></a>')

        over(inner)
        over(inner)
        await vi.waitFor(() => expect(loaded).toEqual(['song']))

        over(link('<a href="/community">커뮤니티</a>'), 'focusin')
        await vi.waitFor(() => expect(loaded).toEqual(['song', 'community']))
    })

    it('바깥 주소와 드물게 여는 화면은 받지 않음', async () => {
        const { pageLoaderFor } = await start()

        over(link('<a href="https://example.com/songs/1">바깥</a>'))
        over(link('<a href="/admin/users">관리</a>'))
        await Promise.resolve()

        expect(loaded).toEqual([])
        expect(pageLoaderFor('/admin/users')).toBeUndefined()
    })

    it('비슷한 주소도 맞는 화면으로 고름', async () => {
        const module = await start()

        expect(module.pageLoaderFor('/lists/new')).toBe(module.loadListEditor)
        expect(module.pageLoaderFor('/lists/3')).toBe(module.loadListDetail)
        expect(module.pageLoaderFor('/artists/12/songs')).toBe(module.loadArtistSongs)
        expect(module.pageLoaderFor('/artists/Red%20Hot')).toBe(module.loadArtist)
        expect(module.pageLoaderFor('/dig/weekly')).toBe(module.loadDig)
    })

    it('첫 화면이 뜬 뒤 쉬는 동안 자주 가는 화면을 받고, 회원 화면은 로그인한 적이 있는 기기에서만', async () => {
        await start()
        await idle()
        expect(loaded).toEqual(expect.arrayContaining(['song', 'artist', 'album', 'reviews', 'community', 'login']))
        expect(loaded).not.toContain('dashboard')

        await start({ member: true })
        await idle()
        expect(loaded).toEqual(expect.arrayContaining(['song', 'dashboard', 'dig', 'profile']))
        expect(loaded).not.toContain('login')
    })

    it.each([[{ saveData: true }], [{ effectiveType: '2g' }]])('데이터 절약이나 느린 통신(%o)에서는 누르려는 화면만 받음', async (connection) => {
        await start({ connection })

        expect(idle).toBeNull()
        over(link('<a href="/reviews">리뷰</a>'))
        await vi.waitFor(() => expect(loaded).toEqual(['reviews']))
    })
})
