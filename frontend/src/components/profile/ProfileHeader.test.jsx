import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ProfileHeader from './ProfileHeader'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('../../utils/media', () => ({
    mediaEnabled: true,
    mediaUrl: (path) => (path ? `https://media.test/${path}` : null),
}))

const props = {
    username: 'wave_fan',
    avatarPath: 'avatars/1/a.jpg',
    cover: null,
    bio: '',
    stats: [{ key: 'reviews', label: '리뷰', value: 0, onClick: vi.fn() }],
    action: null,
}

describe('ProfileHeader', () => {
    it('본인 프로필은 아바타를 누르면 사진이 있어도 바로 파일 고르기를 엶', async () => {
        const { events, container } = renderWithProviders(<ProfileHeader {...props} onAvatarChanged={vi.fn()} />, { user: { id: 1, username: 'wave_fan' } })
        const click = vi.spyOn(container.querySelector('input[type="file"]'), 'click')

        await events.click(screen.getByRole('button', { name: '프로필 사진 바꾸기' }))

        expect(click).toHaveBeenCalled()
        expect(screen.queryByRole('heading', { name: '프로필 사진 바꾸기' })).not.toBeInTheDocument()
    })

    it('숫자를 누르면 그 숫자의 동작을 하고, 값을 모르면 —로 보임', async () => {
        const onFollowers = vi.fn()
        const stats = [
            { key: 'reviews', label: '리뷰', value: null, onClick: vi.fn() },
            { key: 'followers', label: '팔로워', value: 12, onClick: onFollowers },
        ]
        const { events } = renderWithProviders(<ProfileHeader {...props} stats={stats} />)

        expect(screen.getByRole('button', { name: /리뷰/ })).toHaveTextContent('—')
        await events.click(screen.getByRole('button', { name: /팔로워/ }))
        expect(onFollowers).toHaveBeenCalledTimes(1)
    })

    it('소개가 없으면 안내 문구 없이 비움', () => {
        const { rerender } = renderWithProviders(<ProfileHeader {...props} bio="밤에 듣는 음악" />)
        expect(screen.getByText('밤에 듣는 음악')).toBeInTheDocument()

        rerender(<ProfileHeader {...props} bio="" />)
        expect(screen.queryByText(/소개/)).toBeNull()
    })

    it('본인 프로필은 이름 옆 톱니바퀴로 설정 메뉴를 엶', async () => {
        const onEdit = vi.fn()
        const { events } = renderWithProviders(<ProfileHeader {...props} settings={[{ key: 'edit', label: '프로필 수정', onSelect: onEdit }]} />)

        await events.click(screen.getByRole('button', { name: '프로필 설정' }))
        await events.click(screen.getByRole('menuitem', { name: '프로필 수정' }))

        expect(onEdit).toHaveBeenCalledTimes(1)
    })

    it('다른 사람 프로필의 아바타는 단추가 아니고 톱니바퀴도 없음', () => {
        renderWithProviders(<ProfileHeader {...props} />)

        expect(screen.queryByRole('button', { name: '프로필 설정' })).not.toBeInTheDocument()

        expect(screen.queryByRole('button', { name: '프로필 사진 바꾸기' })).not.toBeInTheDocument()
    })
})
