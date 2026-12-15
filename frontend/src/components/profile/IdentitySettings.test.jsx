import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import IdentitySettings from './IdentitySettings'

vi.mock('../../api/axios', () => ({ default: { post: vi.fn(), delete: vi.fn() } }))
vi.mock('../../hooks/useSocialProviders', () => ({ default: () => ['google', 'kakao'] }))

const ME = { user: { id: 1, username: '파도' } }

// 비밀번호 칸은 ProfileSettings가 그리므로 제목만 같은 이름으로 둠
function renderSettings(props) {
    return renderWithProviders(
        <>
            <h2 id="settings-password-title">비밀번호 설정</h2>
            <IdentitySettings linked={['google']} hasPassword onChanged={vi.fn()} {...props} />
        </>,
        ME,
    )
}

describe('IdentitySettings 연결 해제', () => {
    beforeEach(() => {
        api.post.mockReset()
        api.delete.mockReset()
        // jsdom에는 scrollIntoView가 없음
        Element.prototype.scrollIntoView = vi.fn()
    })

    it('해제하면 알리고 계정 정보를 다시 읽음', async () => {
        api.delete.mockResolvedValue({})
        const onChanged = vi.fn().mockResolvedValue()
        const { events } = renderSettings({ onChanged })

        await events.click(screen.getByRole('button', { name: '구글 연결 해제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/users/me/identities/google')
        expect(await screen.findByText('구글 연결을 해제했습니다.')).toBeInTheDocument()
        expect(onChanged).toHaveBeenCalledTimes(1)
        expect(screen.queryByRole('alert')).toBeNull()
    })

    it('실패하면 그 줄에 이유를 알리고 다시 누를 수 있음', async () => {
        api.delete.mockRejectedValue({ response: { status: 500, data: {} } })
        const onChanged = vi.fn()
        const { events } = renderSettings({ onChanged })

        await events.click(screen.getByRole('button', { name: '구글 연결 해제' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('연결을 해제하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        expect(alert.closest('li')).toHaveTextContent('구글')
        expect(onChanged).not.toHaveBeenCalled()
        await waitFor(() => expect(screen.getByRole('button', { name: '구글 연결 해제' })).toBeEnabled())
    })

    it('마지막 로그인 방법이라 막히면 비밀번호 설정 칸으로 초점을 옮기는 링크를 줌', async () => {
        api.delete.mockRejectedValue({ response: { status: 409, data: { message: '서버 문구' } } })
        const { events, getLocation } = renderSettings({ hasPassword: false })

        await events.click(screen.getByRole('button', { name: '구글 연결 해제' }))

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('남는 로그인 방법이 없어 해제할 수 없습니다. 위 비밀번호 설정을 먼저 마쳐 주세요.')
        const before = getLocation()
        await events.click(screen.getByRole('link', { name: '비밀번호 설정' }))
        expect(screen.getByRole('heading', { name: '비밀번호 설정' })).toHaveFocus()
        expect(getLocation()).toBe(before)
    })
})
