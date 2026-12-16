import { act, screen, waitFor } from '@testing-library/react'
import { Link, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import RouteFocus from '../components/layout/RouteFocus'
import { setMediaMatches } from '../test/browserMocks'
import { renderWithProviders } from '../test/render'
import ListEditorPage from './ListEditorPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../utils/kick', () => ({ kick: vi.fn() }))

const PICKED = Array.from({ length: 6 }, (_, index) => ({
    type: 'SONG',
    itunesId: 100 + index,
    title: `곡 ${index + 1}`,
    artist: '가수',
    imageUrl: null,
}))

// 검색 선택기 대신 고른 결과를 바로 넘기는 단추
vi.mock('../components/lists/ListMusicPicker', () => ({
    default: function PickerStub({ onDone, onClose }) {
        return (
            <button type="button" onClick={() => { onDone(PICKED); onClose() }}>고른 음악 담기</button>
        )
    },
}))

const itemPosts = []
const flush = () => act(() => new Promise((resolve) => { setTimeout(resolve, 20) }))
const itemIdOf = (index) => 1001 + index

async function fillAndSubmit(events) {
    await events.click(screen.getByRole('button', { name: /이 리스트에 음악 담기/ }))
    await events.click(screen.getByRole('button', { name: '고른 음악 담기' }))
    await events.type(screen.getByRole('textbox', { name: /제목/ }), '겨울 노래')
    await events.click(screen.getByRole('button', { name: '리스트 만들기' }))
}

describe('ListEditorPage 항목 저장', () => {
    beforeEach(() => {
        itemPosts.length = 0
        api.post.mockReset()
        api.put.mockReset()
        api.post.mockImplementation((url, body) => {
            if (url === '/api/lists') return Promise.resolve({ data: { id: 50 } })
            return new Promise((resolve, reject) => itemPosts.push({ body, resolve, reject }))
        })
        api.put.mockResolvedValue({ data: [] })
    })

    const renderEditor = () => renderWithProviders(<ListEditorPage />, {
        route: '/lists/new',
        path: '/lists/new',
        user: { id: 1, username: 'me' },
    })

    it('제목 칸은 보이는 필수 표시(*)와 같게 낭독기에도 필수로 알림', () => {
        renderEditor()

        expect(screen.getByRole('textbox', { name: /제목/ })).toHaveAttribute('aria-required', 'true')
    })

    it('좁은 화면 고정 저장 막대는 스크롤 여백 보정 표시를 달고 있음', () => {
        renderEditor()

        const bar = screen.getByRole('button', { name: '만들기' }).closest('[data-scroll-inset]')
        expect(bar).toHaveAttribute('data-scroll-inset', 'list-bar')
    })

    it('좁은 화면은 음악·정보 탭으로 나뉘고, 제목 없이 저장하면 정보 탭으로 옮겨 제목에 초점', async () => {
        const { events } = renderEditor()
        const musicTab = screen.getByRole('tab', { name: '음악' })
        expect(musicTab).toHaveAttribute('aria-selected', 'true')
        const addButton = screen.getByRole('button', { name: /이 리스트에 음악 담기/ })
        const titleBox = screen.getByRole('textbox', { name: /제목/ })
        expect(screen.getByRole('tabpanel', { name: '음악' })).toContainElement(addButton)
        expect(titleBox.closest('section')).toHaveClass('hidden', 'lg:block')

        await events.click(screen.getByRole('button', { name: /이 리스트에 음악 담기/ }))
        await events.click(screen.getByRole('button', { name: '고른 음악 담기' }))
        expect(musicTab).toHaveTextContent('음악 6')
        expect(screen.getAllByText('가수 · 곡')).toHaveLength(6)
        await events.click(screen.getByRole('button', { name: '만들기' }))

        expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true')
        expect(screen.getByRole('tabpanel', { name: '정보' })).toContainElement(titleBox)
        expect(addButton.closest('section')).toHaveClass('hidden')
        await waitFor(() => expect(titleBox).toHaveFocus())
        expect(api.post).not.toHaveBeenCalled()
    })

    it('설정 세 가지는 이름과 설명이 따로 읽히는 스위치', async () => {
        const { events } = renderEditor()
        const ranked = screen.getByRole('switch', { name: '리스트에 순위 표시' })
        expect(ranked).toHaveAccessibleDescription('켜면 항목에 1, 2, 3… 번호가 붙고 순서가 순위가 됩니다.')
        expect(screen.getByRole('switch', { name: '비공개 리스트' })).not.toBeChecked()
        expect(screen.getByRole('switch', { name: '내 프로필에 고정' })).not.toBeChecked()

        await events.click(screen.getByText('리스트에 순위 표시'))
        expect(ranked).toBeChecked()
    })

    it('새 항목은 동시 4개까지만 추가하고, 끝난 순서와 상관없이 화면 순서대로 순서를 저장', async () => {
        const { events } = renderEditor()
        await fillAndSubmit(events)

        await waitFor(() => expect(itemPosts).toHaveLength(4))
        await flush()
        expect(itemPosts).toHaveLength(4)
        expect(itemPosts.map((post) => post.body.itunesId)).toEqual([100, 101, 102, 103])

        itemPosts[3].resolve({ data: { itemId: itemIdOf(3) } })
        itemPosts[1].resolve({ data: { itemId: itemIdOf(1) } })
        await waitFor(() => expect(itemPosts).toHaveLength(6))
        expect(api.put).not.toHaveBeenCalled()

        ;[5, 0, 4, 2].forEach((index) => itemPosts[index].resolve({ data: { itemId: itemIdOf(index) } }))

        await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
        expect(api.put).toHaveBeenCalledWith('/api/lists/50/items', PICKED.map((_, index) => ({ itemId: itemIdOf(index), note: null })))
    })

    it('하나가 실패하면 새 추가는 멈추고 진행 중인 요청을 기다린 뒤 알리며, 다시 저장하면 남은 항목만 추가', async () => {
        const { events } = renderEditor()
        await fillAndSubmit(events)

        await waitFor(() => expect(itemPosts).toHaveLength(4))
        itemPosts[0].reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        await flush()
        expect(itemPosts).toHaveLength(4)
        expect(screen.queryByText(/리스트를 저장하지 못했습니다/)).not.toBeInTheDocument()

        ;[1, 2, 3].forEach((index) => itemPosts[index].resolve({ data: { itemId: itemIdOf(index) } }))
        const notice = await screen.findByText(/리스트는 만들어졌으니 저장을 다시 누르면 이어서 반영합니다/)
        expect(notice.closest('[data-scroll-inset="list-bar"]')).not.toBeNull()
        expect(api.put).not.toHaveBeenCalled()

        // 단추 문구는 저장 중 문구에서 원래 문구로 늦게 돌아옴
        await events.click(await screen.findByRole('button', { name: '리스트 만들기' }))
        await waitFor(() => expect(itemPosts).toHaveLength(7))
        expect(itemPosts.slice(4).map((post) => post.body.itunesId)).toEqual([100, 104, 105])
        ;[4, 5, 6].forEach((postIndex, order) => {
            const index = [0, 4, 5][order]
            itemPosts[postIndex].resolve({ data: { itemId: itemIdOf(index) } })
        })

        await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
        expect(api.post.mock.calls.filter(([url]) => url === '/api/lists')).toHaveLength(1)
        expect(api.put).toHaveBeenCalledWith('/api/lists/50/items', PICKED.map((_, index) => ({ itemId: itemIdOf(index), note: null })))
    })
})

describe('ListEditorPage 빈 양식', () => {
    const MUSIC_MISSING = '음악을 담아 주세요.'
    const TITLE_MISSING = '제목을 입력해 주세요.'

    beforeEach(() => {
        api.post.mockReset()
    })

    const renderEditor = () => renderWithProviders(<ListEditorPage />, {
        route: '/lists/new',
        path: '/lists/new',
        user: { id: 1, username: 'me' },
    })
    const addButton = () => screen.getByRole('button', { name: /이 리스트에 음악 담기/ })
    const titleBox = () => screen.getByRole('textbox', { name: /제목/ })
    const pickMusic = async (events) => {
        await events.click(addButton())
        await events.click(screen.getByRole('button', { name: '고른 음악 담기' }))
    }

    it('담은 음악이 없어도 만들기 단추는 켜져 있음', () => {
        renderEditor()

        expect(screen.getByRole('button', { name: '만들기' })).toBeEnabled()
        expect(screen.getByRole('button', { name: '리스트 만들기' })).toBeEnabled()
    })

    it('음악 없이 누르면 보내지 않고 음악 탭으로 옮겨 담기 칸에서 이유를 알림', async () => {
        const { events } = renderEditor()
        await events.click(screen.getByRole('tab', { name: '정보' }))
        await events.type(titleBox(), '겨울 노래')

        await events.click(screen.getByRole('button', { name: '만들기' }))

        expect(screen.getByRole('tab', { name: '음악' })).toHaveAttribute('aria-selected', 'true')
        await waitFor(() => expect(addButton()).toHaveFocus())
        expect(addButton()).toHaveAccessibleDescription(MUSIC_MISSING)
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent(MUSIC_MISSING)
        expect(alert.closest('[data-scroll-inset="list-bar"]')).not.toBeNull()
        expect(api.post).not.toHaveBeenCalled()
    })

    it('둘 다 비었으면 음악부터 알리고, 담은 뒤 다시 누르면 제목으로 옮김', async () => {
        const { events } = renderEditor()

        await events.click(screen.getByRole('button', { name: '만들기' }))
        await waitFor(() => expect(addButton()).toHaveFocus())
        expect(screen.getByText(MUSIC_MISSING)).toBeInTheDocument()

        await pickMusic(events)
        expect(screen.queryByText(MUSIC_MISSING)).toBeNull()

        await events.click(screen.getByRole('button', { name: '만들기' }))
        expect(screen.getByRole('tab', { name: '정보' })).toHaveAttribute('aria-selected', 'true')
        await waitFor(() => expect(titleBox()).toHaveFocus())
        expect(titleBox()).toHaveAccessibleDescription(TITLE_MISSING)
        expect(api.post).not.toHaveBeenCalled()
    })

    it('담았던 음악을 모두 빼도 다시 누르기 전에는 알리지 않음', async () => {
        const { events } = renderEditor()
        await events.click(screen.getByRole('button', { name: '만들기' }))
        await pickMusic(events)

        for (const { title } of PICKED) await events.click(screen.getByRole('button', { name: `${title} 빼기` }))

        expect(screen.getByText('리스트가 비어 있습니다')).toBeInTheDocument()
        expect(screen.queryByText(MUSIC_MISSING)).toBeNull()
    })

    it('1024px 이상은 저장 단추 위에서 알림', async () => {
        setMediaMatches('(min-width: 1024px)', true)
        const { events } = renderEditor()
        await events.type(titleBox(), '겨울 노래')
        const submit = screen.getByRole('button', { name: '리스트 만들기' })

        await events.click(submit)

        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent(MUSIC_MISSING)
        expect(alert.nextElementSibling).toBe(submit)
        expect(screen.getByText('리스트가 비어 있습니다')).toHaveClass('text-mb-danger')
        await waitFor(() => expect(addButton()).toHaveFocus())
        expect(api.post).not.toHaveBeenCalled()
    })
})

describe('ListEditorPage 저장 실패 안내', () => {
    const LIST = {
        id: 5,
        title: '겨울 노래',
        description: '',
        ranked: false,
        private: false,
        pinned: false,
        bannerPath: null,
        owner: { username: 'me' },
        items: [{ itemId: 1, type: 'SONG', itunesId: 100, title: '곡 1', artist: '가수', imageUrl: null, artistImage: null, note: null }],
    }
    const REASON = '지금은 저장할 수 없습니다.'
    const failure = () => Object.assign(new Error('500'), { response: { status: 500, data: { message: REASON } } })
    const inBar = (node) => node.closest('[data-scroll-inset="list-bar"]') !== null

    beforeEach(() => {
        api.get.mockReset()
        api.put.mockReset()
        api.get.mockResolvedValue({ data: LIST })
        api.put.mockRejectedValue(failure())
    })

    const openEditor = async () => {
        const result = renderWithProviders(<ListEditorPage />, { route: '/lists/5/edit', path: '/lists/:listId/edit', user: { id: 1, username: 'me' } })
        expect(await screen.findByRole('textbox', { name: /제목/ })).toHaveValue(LIST.title)
        return result
    }
    // 첫째는 1024px 미만 고정 막대, 둘째는 1024px 이상 정보 칸의 단추
    const saveButtons = () => screen.getAllByRole('button', { name: '저장' })

    it('좁은 화면은 어느 탭에서나 보이도록 고정 막대에 한 번만 알림', async () => {
        const { events } = await openEditor()

        await events.click(saveButtons()[0])

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(REASON)
        expect(inBar(alert)).toBe(true)
        expect(alert.closest('section')).toBeNull()
        expect(screen.getByRole('tab', { name: /음악/ })).toHaveAttribute('aria-selected', 'true')

        await events.click(screen.getByRole('tab', { name: '정보' }))
        expect(screen.getAllByRole('alert')).toEqual([alert])
    })

    it('1024px 이상은 정보 칸의 저장 단추 위에 한 번만 알림', async () => {
        setMediaMatches('(min-width: 1024px)', true)
        const { events } = await openEditor()
        const save = saveButtons()[1]

        await events.click(save)

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(REASON)
        expect(inBar(alert)).toBe(false)
        expect(alert.closest('section')).toContainElement(save)
    })

    it('다시 누르면 이전 안내를 지우고, 또 실패하면 다시 알림', async () => {
        const { events } = await openEditor()
        await events.click(saveButtons()[0])
        await screen.findByRole('alert')

        let fail
        api.put.mockReturnValueOnce(new Promise((_, reject) => { fail = () => reject(failure()) }))
        await events.click((await screen.findAllByRole('button', { name: '저장' }))[0])
        expect(screen.queryByRole('alert')).toBeNull()

        fail()
        expect(await screen.findByRole('alert')).toHaveTextContent(REASON)
    })

    it('실패한 뒤 제목을 지우고 다시 누르면 제목 안내만 남음', async () => {
        const { events } = await openEditor()
        await events.click(saveButtons()[0])
        await screen.findByRole('alert')

        await events.clear(screen.getByRole('textbox', { name: /제목/ }))
        await events.click((await screen.findAllByRole('button', { name: '저장' }))[0])

        expect(screen.getByRole('alert')).toHaveTextContent('제목을 입력해 주세요.')
    })

    it('안내로 높아진 고정 막대만큼 스크롤 여백을 늘리고, 안내가 사라지면 되돌림', async () => {
        const { events } = await openEditor()
        const bar = document.querySelector('[data-scroll-inset="list-bar"]')
        Object.defineProperty(bar, 'offsetHeight', { value: 89 })
        const inset = () => document.documentElement.style.getPropertyValue('--mb-inset-top')
        expect(inset()).toBe('')

        await events.click(saveButtons()[0])
        await screen.findByRole('alert')
        expect(inset()).toBe('89px')

        api.put.mockReturnValueOnce(new Promise(() => {}))
        await events.click((await screen.findAllByRole('button', { name: '저장' }))[0])
        expect(inset()).toBe('')
    })
})

describe('ListEditorPage 불러오기 오류·권한 없음', () => {
    const LIST = {
        id: 5,
        title: '겨울 노래',
        description: '',
        ranked: false,
        private: false,
        pinned: false,
        bannerPath: null,
        owner: { username: 'me' },
        items: [],
    }

    beforeEach(() => {
        api.get.mockReset()
    })

    // 첫 화면에서 링크로 편집 화면에 들어가 경로 이동 초점 처리를 거침
    const renderFromLink = (user = { id: 1, username: 'me' }) => renderWithProviders(
        <>
            <RouteFocus />
            <main id="main">
                <Routes>
                    <Route path="/" element={<Link to="/lists/5/edit">편집으로 이동</Link>} />
                    <Route path="/lists/:listId/edit" element={<ListEditorPage />} />
                </Routes>
            </main>
        </>,
        { user },
    )

    it('불러오기 실패는 h1 오류 제목으로 초점을 옮기고 alert로 알리며, 다시 시도는 화면을 새로 고치지 않고 데이터만 다시 받음', async () => {
        let fail = true
        api.get.mockImplementation(() => (fail
            ? Promise.reject(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
            : Promise.resolve({ data: LIST })))
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '편집으로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '리스트를 불러오지 못했습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).not.toBeNull()

        fail = false
        await events.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(await screen.findByRole('heading', { level: 1, name: '리스트 편집' })).toBeInTheDocument()
        expect(screen.getByRole('textbox', { name: /제목/ })).toHaveValue('겨울 노래')
        expect(api.get).toHaveBeenCalledTimes(2)
    })

    it('남의 리스트는 h1 안내 제목으로 초점을 옮기고 alert는 쓰지 않음', async () => {
        api.get.mockResolvedValue({ data: { ...LIST, owner: { username: 'other' } } })
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '편집으로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '내 리스트만 편집할 수 있습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).toBeNull()
        expect(screen.getByRole('link', { name: '리스트 보기' })).toHaveAttribute('href', '/lists/5')
    })

    it('없는 리스트(404)도 h1 안내 제목이고 alert는 쓰지 않음', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('Not Found'), { response: { status: 404 } }))
        const { events } = renderFromLink()

        await events.click(screen.getByRole('link', { name: '편집으로 이동' }))
        const heading = await screen.findByRole('heading', { level: 1, name: '리스트를 찾을 수 없습니다' })
        await waitFor(() => expect(heading).toHaveFocus())
        expect(heading.closest('[role="alert"]')).toBeNull()
    })
})
