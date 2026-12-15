import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import AddToListDialog from './AddToListDialog'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../utils/media', () => ({ mediaUrl: (path) => (path ? `https://media.test/${path}` : null) }))

const SONG = { title: '첫 곡', sub: '혁오', cover: 'https://cover.test/song/100x100bb.jpg' }

const renderDialog = (props = {}) => renderWithProviders(
    <AddToListDialog type="SONG" itunesId={101} target={SONG} onClose={() => {}} {...props} />,
    { user: { id: 1, username: 'me' } },
)

describe('AddToListDialog 새 리스트 공개 범위', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.get.mockResolvedValue({ data: [] })
        api.post.mockImplementation((url) => Promise.resolve({ data: url === '/api/lists' ? { id: 9, title: '새벽' } : {} }))
    })

    it('기본은 공개로 만든다는 안내를 보여 주고 그대로 만들면 공개로 요청', async () => {
        const { events } = renderDialog()

        const title = await screen.findByLabelText('새 리스트 제목')
        const privateBox = screen.getByRole('checkbox', { name: '비공개로 만들기' })
        expect(privateBox).not.toBeChecked()
        expect(privateBox).toHaveAccessibleDescription('공개 리스트로 만들어 다른 사람의 탐색·피드·프로필에도 나옵니다.')

        await events.type(title, '새벽')
        await events.click(screen.getByRole('button', { name: '만들고 담기' }))

        expect(api.post).toHaveBeenCalledWith('/api/lists', { title: '새벽', description: '', ranked: false, private: false })
    })

    it('비공개로 만들기를 켜면 비공개로 요청하고 목록에 비공개로 표시', async () => {
        const { events } = renderDialog()

        await events.type(await screen.findByLabelText('새 리스트 제목'), '새벽')
        await events.click(screen.getByRole('checkbox', { name: '비공개로 만들기' }))
        expect(screen.getByRole('checkbox', { name: '비공개로 만들기' })).toHaveAccessibleDescription('나만 볼 수 있는 리스트로 만듭니다.')
        await events.click(screen.getByRole('button', { name: '만들고 담기' }))

        expect(api.post).toHaveBeenCalledWith('/api/lists', { title: '새벽', description: '', ranked: false, private: true })
        expect(await screen.findByText('비공개 · 1개')).toBeInTheDocument()
    })
})

describe('AddToListDialog 리스트를 알아보는 그림', () => {
    const list = (id, title, extra = {}) => ({ id, title, ranked: false, private: false, itemCount: 2, contains: false, bannerPath: null, previewImages: [], ...extra })
    const row = (title) => screen.getByText(title).closest('button')
    const images = (title) => [...row(title).querySelectorAll('img')].map((img) => img.getAttribute('src'))

    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
        api.post.mockResolvedValue({ data: {} })
    })

    it('배너가 있으면 배너, 없으면 앞 커버 네 장, 담긴 것이 없으면 그림 없이 아이콘', async () => {
        api.get.mockResolvedValue({ data: [
            list(1, '배너 리스트', { bannerPath: 'lists/1.webp', previewImages: ['https://cover.test/a.jpg'] }),
            list(2, '커버 리스트', { previewImages: ['a', 'b', 'c', 'd', 'e'].map((name) => `https://cover.test/${name}.jpg`) }),
            list(3, '빈 리스트', { itemCount: 0 }),
        ] })
        renderDialog()

        await screen.findByText('배너 리스트')
        expect(images('배너 리스트')).toEqual(['https://media.test/lists/1.webp'])
        expect(images('커버 리스트')).toEqual(['a', 'b', 'c', 'd'].map((name) => `https://cover.test/${name}.jpg`))
        expect(images('빈 리스트')).toEqual([])
        expect(row('빈 리스트').querySelector('svg')).toBeInTheDocument()
    })

    it('배너를 불러오지 못하면 커버로 대신함', async () => {
        api.get.mockResolvedValue({ data: [list(1, '배너 리스트', { bannerPath: 'lists/1.webp', previewImages: ['https://cover.test/a.jpg'] })] })
        renderDialog()

        await screen.findByText('배너 리스트')
        fireEvent.error(row('배너 리스트').querySelector('img'))
        expect(images('배너 리스트')).toEqual(['https://cover.test/a.jpg'])
    })

    it('담을 곡의 커버와 아티스트를 창 머리에 보이고, 담으면 그 커버가 리스트 그림에 더해짐', async () => {
        api.get.mockResolvedValue({ data: [list(1, '새벽', { previewImages: ['https://cover.test/a.jpg'] })] })
        const { events } = renderDialog()

        const dialog = screen.getByRole('dialog', { name: '리스트에 담기' })
        expect(within(dialog).getByText('첫 곡 · 혁오')).toBeInTheDocument()
        expect(dialog.querySelector('img')).toHaveAttribute('src', 'https://cover.test/song/200x200bb.jpg')

        await events.click(await screen.findByRole('button', { name: /새벽/ }))
        expect(await screen.findByText('담김')).toBeInTheDocument()
        expect(images('새벽')).toEqual(['https://cover.test/a.jpg', 'https://cover.test/song/200x200bb.jpg'])
    })

    it('그림 값이 없는 이전 응답에서도 담을 수 있음', async () => {
        api.get.mockResolvedValue({ data: [{ id: 1, title: '새벽', ranked: false, private: false, itemCount: 0, contains: false }] })
        const { events } = renderDialog({ type: 'ARTIST', target: { title: '혁오', photo: null } })

        await events.click(await screen.findByRole('button', { name: /새벽/ }))
        expect(await screen.findByText('담김')).toBeInTheDocument()
        expect(api.post).toHaveBeenCalledWith('/api/lists/1/items', { type: 'ARTIST', itunesId: 101 })
    })
})
