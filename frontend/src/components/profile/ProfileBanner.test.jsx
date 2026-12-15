import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import { renderCrop } from '../../utils/avatarCrop'
import ProfileBanner from './ProfileBanner'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const me = { id: 1, username: 'wave_fan' }
const baseProps = {
    username: 'wave_fan',
    loginId: 'wave_fan',
    avatarPath: null,
    usernameChangeableAt: null,
    onAvatarChanged: vi.fn(),
    onUsernameChanged: vi.fn(),
}
const renderBanner = (props = {}) => renderWithProviders(<ProfileBanner {...baseProps} {...props} />, { user: me })

const media = vi.hoisted(() => ({ enabled: true }))
vi.mock('../../utils/media', () => ({
    get mediaEnabled() { return media.enabled },
    mediaUrl: (path) => (media.enabled && path ? `https://media.test/${path}` : null),
}))

// jsdom은 이미지 디코드와 canvas를 구현하지 않으므로 크기와 결과만 흉내 냄
const decoded = { width: 800, height: 600, fail: false }
const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() }
const originals = {}

function stubBrowser() {
    originals.createObjectURL = URL.createObjectURL
    originals.revokeObjectURL = URL.revokeObjectURL
    URL.createObjectURL = vi.fn(() => 'blob:picked')
    URL.revokeObjectURL = vi.fn()
    const image = HTMLImageElement.prototype
    originals.decode = Object.getOwnPropertyDescriptor(image, 'decode')
    originals.naturalWidth = Object.getOwnPropertyDescriptor(image, 'naturalWidth')
    originals.naturalHeight = Object.getOwnPropertyDescriptor(image, 'naturalHeight')
    Object.defineProperty(image, 'decode', {
        configurable: true,
        value() { return decoded.fail ? Promise.reject(new Error('decode')) : Promise.resolve() },
    })
    Object.defineProperty(image, 'naturalWidth', { configurable: true, get: () => decoded.width })
    Object.defineProperty(image, 'naturalHeight', { configurable: true, get: () => decoded.height })
    const canvas = HTMLCanvasElement.prototype
    originals.getContext = canvas.getContext
    originals.toBlob = canvas.toBlob
    canvas.getContext = () => context
    canvas.toBlob = (callback) => callback(new Blob(['jpeg'], { type: 'image/jpeg' }))
}

function restoreBrowser() {
    URL.createObjectURL = originals.createObjectURL
    URL.revokeObjectURL = originals.revokeObjectURL
    const image = HTMLImageElement.prototype
    for (const key of ['decode', 'naturalWidth', 'naturalHeight']) {
        if (originals[key]) Object.defineProperty(image, key, originals[key])
        else delete image[key]
    }
    HTMLCanvasElement.prototype.getContext = originals.getContext
    HTMLCanvasElement.prototype.toBlob = originals.toBlob
}

const photoFile = () => new File(['raw'], 'me.png', { type: 'image/png' })
const fileInput = (container) => container.querySelector('input[type="file"]')

describe('ProfileBanner', () => {
    beforeEach(() => {
        media.enabled = true
        Object.assign(decoded, { width: 800, height: 600, fail: false })
        context.drawImage.mockReset()
        api.get.mockReset()
        api.put.mockReset()
        api.delete.mockReset()
        api.get.mockResolvedValue({ data: { available: true, reason: null, message: null } })
        stubBrowser()
    })

    afterEach(restoreBrowser)

    it('사용자 이름과 아이디를 보이고 소셜 전용 계정은 아이디 대신 계정 종류를 보임', () => {
        const { unmount } = renderBanner({ username: '파도', loginId: 'wave_fan' })
        expect(screen.getByText('파도', { selector: 'p' })).toBeInTheDocument()
        expect(screen.getByText('아이디 wave_fan')).toBeInTheDocument()
        unmount()

        renderBanner({ username: '파도', loginId: null })
        expect(screen.getByText('소셜 로그인 계정')).toBeInTheDocument()
    })

    it('사진이 없으면 사진 변경으로 바로 파일을 골라 잘라 올리고 내 정보에 반영', async () => {
        api.put.mockResolvedValue({ data: { avatarPath: 'avatars/1/new.jpg' } })
        const onAvatarChanged = vi.fn()
        const { events, auth, container } = renderBanner({ onAvatarChanged })
        const click = vi.spyOn(fileInput(container), 'click')

        await events.click(screen.getByRole('button', { name: '사진 변경' }))
        expect(click).toHaveBeenCalled()
        await events.upload(fileInput(container), photoFile())
        expect(await screen.findByRole('heading', { name: '사진 자르기' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '저장' }))

        await vi.waitFor(() => expect(onAvatarChanged).toHaveBeenCalledWith('avatars/1/new.jpg'))
        const [url, body, config] = api.put.mock.calls[0]
        expect(url).toBe('/api/users/me/avatar')
        expect(body.get('file')).toBeInstanceOf(Blob)
        expect(config.headers['Content-Type']).toBe('multipart/form-data')
        expect(auth.updateUser).toHaveBeenCalledWith({ avatarPath: 'avatars/1/new.jpg' })
        expect(screen.queryByRole('heading', { name: '사진 자르기' })).not.toBeInTheDocument()
    })

    it('올리지 못하면 자르기 창에 서버 안내를 보이고 창은 유지', async () => {
        api.put.mockRejectedValue({ response: { data: { message: '사진은 2MB 이하만 올릴 수 있습니다.' } } })
        const { events, container } = renderBanner()

        await events.upload(fileInput(container), photoFile())
        await events.click(await screen.findByRole('button', { name: '저장' }))

        expect(await screen.findByText('사진은 2MB 이하만 올릴 수 있습니다.')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: '사진 자르기' })).toBeInTheDocument()
    })

    it.each([
        ['사진이 아닌 파일', () => new File(['%PDF'], 'me.pdf', { type: 'application/pdf' }), {}, '사진 파일만 올릴 수 있습니다.'],
        ['20MB 넘는 사진', () => Object.defineProperty(photoFile(), 'size', { value: 20 * 1024 * 1024 + 1 }), {}, '20MB 이하 사진만 열 수 있습니다.'],
        ['한 변이 64px보다 작은 사진', photoFile, { width: 300, height: 63 }, '가로·세로가 64px 이상인 사진을 골라 주세요.'],
    ])('올릴 수 없는 파일(%s)은 자르기 창 없이 이유를 알림', async (_, makeFile, size, message) => {
        Object.assign(decoded, size)
        const { container } = renderBanner()

        // accept 속성은 안내일 뿐이라 다른 형식도 고를 수 있음
        await userEvent.setup({ applyAccept: false }).upload(fileInput(container), makeFile())

        expect(await screen.findByText(message)).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '사진 자르기' })).not.toBeInTheDocument()
        expect(api.put).not.toHaveBeenCalled()
    })

    it('브라우저가 열 수 없는 형식이면 자르기 창 없이 안내', async () => {
        decoded.fail = true
        const { events, container } = renderBanner()

        await events.upload(fileInput(container), new File(['raw'], 'me.heic', { type: 'image/heic' }))

        expect(await screen.findByText('이 사진 형식은 열 수 없습니다. JPG나 PNG로 올려 주세요.')).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: '사진 자르기' })).not.toBeInTheDocument()
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:picked')
    })

    it('사진이 있으면 업로드와 삭제를 고르는 창을 열고, 한 번 더 확인한 뒤 삭제할 수 있음', async () => {
        api.delete.mockResolvedValue({})
        const onAvatarChanged = vi.fn()
        const { events, auth } = renderBanner({ avatarPath: 'avatars/1/old.jpg', onAvatarChanged })

        await events.click(screen.getByRole('button', { name: '사진 변경' }))
        expect(screen.getByRole('heading', { name: '프로필 사진 바꾸기' })).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '현재 사진 삭제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await events.click(screen.getByRole('button', { name: '사진 삭제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/users/me/avatar')
        await vi.waitFor(() => expect(onAvatarChanged).toHaveBeenCalledWith(null))
        expect(auth.updateUser).toHaveBeenCalledWith({ avatarPath: null })
        expect(screen.queryByRole('heading', { name: '현재 사진을 삭제하시겠습니까?' })).not.toBeInTheDocument()
    })

    it('사진 저장소 주소가 없으면 사진 변경 단추를 숨김', () => {
        media.enabled = false
        renderBanner()

        expect(screen.queryByRole('button', { name: '사진 변경' })).not.toBeInTheDocument()
        // 사용자 이름 줄과 아이디 줄은 그대로
        expect(screen.getByText('wave_fan', { selector: 'p' })).toBeInTheDocument()
        expect(screen.getByText('아이디 wave_fan')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '사용자 이름 변경' })).toHaveTextContent('이름 변경')
    })

    it('사용자 이름을 바꾸면 서버 값으로 화면과 상단 메뉴를 함께 갱신', async () => {
        const updated = { username: '새파도', usernameChangeableAt: '2026-12-18T10:00:00' }
        api.put.mockResolvedValue({ data: updated })
        const onUsernameChanged = vi.fn()
        const { events, auth } = renderBanner({ onUsernameChanged })

        await events.click(screen.getByRole('button', { name: '사용자 이름 변경' }))
        const field = screen.getByLabelText('새 사용자 이름')
        expect(field).toHaveFocus()
        await events.clear(field)
        await events.type(field, '새파도')
        expect(await screen.findByText('사용할 수 있는 이름입니다.')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '바꾸기' }))

        expect(api.put).toHaveBeenCalledWith('/api/users/me/username', { username: '새파도' })
        await vi.waitFor(() => expect(onUsernameChanged).toHaveBeenCalledWith(updated))
        expect(auth.updateUser).toHaveBeenCalledWith({ username: '새파도' })
        expect(screen.queryByRole('heading', { name: '사용자 이름 변경' })).not.toBeInTheDocument()
    })

    it('지금 이름 그대로는 보내지 않음', async () => {
        const { events } = renderBanner()

        await events.click(screen.getByRole('button', { name: '사용자 이름 변경' }))
        await events.click(screen.getByRole('button', { name: '바꾸기' }))

        expect(api.put).not.toHaveBeenCalled()
        expect(screen.getByText('지금 쓰고 있는 사용자 이름입니다.')).toBeInTheDocument()
    })

    it('변경 간격이 지나기 전에는 이름 변경 대신 다시 바꿀 수 있는 때를 보임', () => {
        renderBanner({ usernameChangeableAt: '2999-01-02T03:04:00' })

        expect(screen.queryByRole('button', { name: '사용자 이름 변경' })).not.toBeInTheDocument()
        expect(screen.getByText('2999.01.02 03:04부터 이름 변경 가능')).toBeInTheDocument()
    })

    it('확대와 위치에 맞춰 원본의 보이는 영역만 512px 이하로 그림', async () => {
        const image = { naturalWidth: 1000, naturalHeight: 500 }

        await renderCrop(image, 2, { x: 0.25, y: 0 })

        // 짧은 변 500을 2배 확대하면 창에 보이는 원본은 250px. 오른쪽으로 창 1/4만큼 옮기면 원본은 62.5px 왼쪽
        expect(context.drawImage).toHaveBeenCalledWith(image, 312.5, 125, 250, 250, 0, 0, 250, 250)
    })
})
