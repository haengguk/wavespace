import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import FollowButton from './FollowButton'

vi.mock('../../api/axios', () => ({ default: { put: vi.fn(), delete: vi.fn() } }))

const ME = { id: 1, username: 'me' }

describe('FollowButton', () => {
    beforeEach(() => {
        api.put.mockReset()
        api.delete.mockReset()
    })

    it('누르면 응답을 기다리지 않고 바로 팔로잉으로 바뀜', async () => {
        let resolve
        api.put.mockReturnValue(new Promise((done) => { resolve = done }))
        const onChange = vi.fn()
        const { events } = renderWithProviders(
            <FollowButton userId={7} username="friend" onChange={onChange} />,
            { user: ME },
        )

        await events.click(screen.getByRole('button', { name: '팔로우, friend' }))

        // 보이는 글자 '팔로잉'이 이름 앞부분에 그대로 들어가고, 이름이 상태를 알리므로 눌림 상태는 겹쳐 쓰지 않음
        const following = screen.getByRole('button', { name: '팔로잉, friend' })
        expect(following).toHaveTextContent('팔로잉')
        expect(following).not.toHaveAttribute('aria-pressed')
        expect(onChange).toHaveBeenLastCalledWith(true)
        expect(api.put).toHaveBeenCalledWith('/api/users/7/follow')
        resolve({ data: null })
    })

    it('커뮤니티(line)에서는 팔로우가 검정, 팔로잉이 선 단추', () => {
        const { unmount } = renderWithProviders(<FollowButton userId={7} username="friend" emphasis="line" />, { user: ME })
        expect(screen.getByRole('button', { name: '팔로우, friend' })).toHaveClass('bg-mb-accent')
        unmount()

        renderWithProviders(<FollowButton userId={7} username="friend" emphasis="line" followed />, { user: ME })
        expect(screen.getByRole('button', { name: '팔로잉, friend' })).toHaveClass('border-mb-outline')
    })

    it('포커스·hover에도 보이는 글자를 바꾸지 않아 보이는 글자가 늘 이름 앞에 들어감', async () => {
        const { events } = renderWithProviders(
            <FollowButton userId={7} username="friend" followed />,
            { user: ME },
        )
        const button = screen.getByRole('button', { name: '팔로잉, friend' })

        await events.tab()
        await events.hover(button)

        expect(button).toHaveFocus()
        // 숨겨 두었다가 바꿔 보이는 다른 글자('언팔로우' 등)가 단추 안에 없음
        expect(button.textContent).toBe('팔로잉')
        expect(button.getAttribute('aria-label').startsWith(button.textContent)).toBe(true)
    })

    it('실패하면 원래대로 되돌리고 이유를 알림', async () => {
        api.delete.mockRejectedValue({ response: { status: 404 } })
        const onChange = vi.fn()
        const { events } = renderWithProviders(
            <FollowButton userId={7} username="friend" followed onChange={onChange} />,
            { user: ME },
        )

        await events.click(screen.getByRole('button', { name: '팔로잉, friend' }))

        expect(await screen.findByText('탈퇴했거나 존재하지 않는 사용자입니다.')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '팔로잉, friend' })).toBeInTheDocument()
        expect(onChange.mock.calls.map(([value]) => value)).toEqual([false, true])
    })

    it.each([
        [false, '팔로우하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
        [true, '팔로우를 취소하지 못했습니다. 잠시 후 다시 시도해 주세요.'],
    ])('그 밖의 실패는 하려던 동작에 맞춰 알림(팔로우 중: %s)', async (followed, message) => {
        api.put.mockRejectedValue({ response: { status: 500 } })
        api.delete.mockRejectedValue({ response: { status: 500 } })
        const { events } = renderWithProviders(
            <FollowButton userId={7} username="friend" followed={followed} />,
            { user: ME },
        )

        await events.click(screen.getByRole('button', { name: /, friend$/ }))

        expect(await screen.findByRole('alert')).toHaveTextContent(message)
    })

    it('로그인하지 않았으면 요청 없이 로그인 화면으로 보내고 돌아올 곳과 누구를 팔로우하려 했는지 남김', async () => {
        const { events, getLocation } = renderWithProviders(
            <FollowButton userId={7} username="friend" avatarPath="/uploads/friend.webp" />,
            { route: '/users/7' },
        )

        await events.click(screen.getByRole('button', { name: '팔로우, friend' }))

        expect(getLocation().pathname).toBe('/login')
        expect(getLocation().state.from.pathname).toBe('/users/7')
        expect(getLocation().state.prompt).toEqual({
            member: { username: 'friend', avatarPath: '/uploads/friend.webp' },
            message: '로그인하면 friend님을 팔로우할 수 있습니다.',
        })
        expect(api.put).not.toHaveBeenCalled()
    })

    it('자기 자신에게는 단추를 그리지 않음', () => {
        renderWithProviders(<FollowButton userId={1} username="me" />, { user: ME })
        expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })
})
