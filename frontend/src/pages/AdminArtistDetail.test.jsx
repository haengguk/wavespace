import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminArtistDetailPage from './AdminArtistDetailPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))

const NONE = { fileName: null, author: null, license: null, status: 'NONE', source: null, focusY: null }
const FOUND = { fileName: 'Auto.jpg', author: '홍길동', license: 'CC BY 4.0', status: 'FOUND', source: 'AUTO', focusY: null }
const MANUAL = { ...FOUND, fileName: 'Picked.jpg', source: 'MANUAL', focusY: 35 }

const artist = (patch = {}) => ({
    id: 3,
    name: 'Frank Ocean',
    itunesArtistId: 442122051,
    wikidataId: 'Q1',
    musicbrainzId: null,
    shownImage: null,
    shownBanner: null,
    photo: NONE,
    banner: NONE,
    fanart: { enabled: false, status: null, thumbUrl: null, backgroundUrl: null },
    ...patch,
})

const renderArtist = async (data) => {
    api.get.mockResolvedValue({ data })
    const view = renderWithProviders(<AdminArtistDetailPage />, {
        route: '/admin/artists/3', path: '/admin/artists/:artistId', user: { id: 1, username: 'admin', role: 'ADMIN' },
    })
    const card = (name) => within(screen.getByRole('heading', { level: 2, name }).parentElement)
    await screen.findByRole('heading', { level: 1, name: 'Frank Ocean' })
    return { ...view, photo: card('프로필 사진'), banner: card('배경 사진') }
}

describe('AdminArtistDetailPage 사진 지정', () => {
    beforeEach(() => {
        for (const method of ['get', 'put', 'patch', 'delete']) api[method].mockReset()
    })

    it('프로필 사진은 파일을 적어야 지정할 수 있고, 저장하면 받은 상세로 바꾸며 입력칸을 비움', async () => {
        api.put.mockResolvedValue({ data: artist({ photo: MANUAL }) })
        const { events, photo } = await renderArtist(artist())
        const input = photo.getByLabelText(/위키미디어 파일 이름/)
        expect(photo.getByRole('button', { name: '지정' })).toBeDisabled()

        await events.type(input, 'File:Picked.jpg')
        expect(photo.getByRole('img', { name: '지정할 사진 미리보기' })).toHaveAttribute('src', expect.stringContaining('Picked.jpg'))
        await events.click(photo.getByRole('button', { name: '지정' }))

        expect(api.put).toHaveBeenCalledWith('/api/admin/artists/3/photo', { fileName: 'File:Picked.jpg' })
        expect(await photo.findByRole('status')).toHaveTextContent('프로필 사진을 지정했습니다.')
        expect(photo.getByText(/관리자 지정/)).toBeInTheDocument()
        await waitFor(() => expect(input).toHaveValue(''))
    })

    it('저장하지 못하면 적은 파일을 남긴 채 이유를 알림', async () => {
        api.put.mockRejectedValue({ response: { data: { message: '자유 이용 라이선스가 아닙니다.' } } })
        const { events, photo } = await renderArtist(artist())
        const input = photo.getByLabelText(/위키미디어 파일 이름/)

        await events.type(input, 'File:Locked.jpg')
        await events.click(photo.getByRole('button', { name: '지정' }))

        expect(await photo.findByText('자유 이용 라이선스가 아닙니다.')).toBeInTheDocument()
        expect(input).toHaveValue('File:Locked.jpg')
        expect(photo.getByRole('button', { name: '지정' })).toBeEnabled()
        expect(photo.queryByRole('status')).not.toBeInTheDocument()
    })

    it('지정 풀기는 관리자가 지정한 사진에만 있고 그 사진만 품', async () => {
        api.delete.mockResolvedValue({ data: artist({ banner: FOUND }) })
        const { events, photo, banner } = await renderArtist(artist({ photo: FOUND, banner: MANUAL }))
        expect(photo.queryByRole('button', { name: '지정 풀기' })).not.toBeInTheDocument()

        await events.click(banner.getByRole('button', { name: '지정 풀기' }))

        expect(api.delete).toHaveBeenCalledWith('/api/admin/artists/3/banner')
        expect(await banner.findByRole('status')).toHaveTextContent('지정을 풀었습니다.')
        expect(banner.queryByRole('button', { name: '지정 풀기' })).not.toBeInTheDocument()
    })

    it('새 배경은 고른 세로 초점과 함께 보냄', async () => {
        api.put.mockResolvedValue({ data: artist({ banner: MANUAL }) })
        const { events, banner } = await renderArtist(artist())
        expect(banner.getByRole('button', { name: '초점 저장' })).toBeDisabled()

        fireEvent.change(banner.getByRole('slider', { name: /세로 초점/ }), { target: { value: '60' } })
        await events.type(banner.getByLabelText(/새 배경 파일/), 'File:Wide.jpg')
        await events.click(banner.getByRole('button', { name: '지정' }))

        expect(api.put).toHaveBeenCalledWith('/api/admin/artists/3/banner', { fileName: 'File:Wide.jpg', focusY: 60 })
        expect(await banner.findByRole('status')).toHaveTextContent('배경 사진을 지정했습니다.')
    })

    it('파일을 비우면 지금 배경의 초점만 저장된 값에서 시작해 바꿈', async () => {
        api.patch.mockResolvedValue({ data: artist({ banner: { ...MANUAL, focusY: 50 } }) })
        const { events, banner } = await renderArtist(artist({ banner: MANUAL }))
        const focus = banner.getByRole('slider', { name: /세로 초점/ })
        expect(focus).toHaveValue('35')

        fireEvent.change(focus, { target: { value: '50' } })
        await events.click(banner.getByRole('button', { name: '초점 저장' }))

        expect(api.patch).toHaveBeenCalledWith('/api/admin/artists/3/banner/focus', { focusY: 50 })
        expect(api.put).not.toHaveBeenCalled()
        expect(await banner.findByRole('status')).toHaveTextContent('초점을 저장했습니다.')
    })
})
