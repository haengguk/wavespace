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
    bio: '',
    followerCount: 0,
    followingCount: 0,
    onOpenFollow: vi.fn(),
    stats: [{ label: '리뷰', value: 0 }],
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

    // 920px 본문(안쪽 872px)에서 4칸 x 112px이면 이름 칸이 236px로 좁아져 칸마다 96px로 둠
    it('통계 열은 칸마다 96px라 4칸이어도 이름 칸 폭 확보', () => {
        const stats = ['리뷰', '좋아요한 곡', '들은 기록', '게시글'].map((label) => ({ label, value: 3 }))
        renderWithProviders(<ProfileHeader {...props} stats={stats} />)

        const column = screen.getByText('좋아요한 곡').closest('dl').parentElement
        expect(column).toHaveClass('lg:w-[calc(var(--stat-cols)*6rem)]')
        expect(column.style.getPropertyValue('--stat-cols')).toBe('4')
    })

    it('다른 사람 프로필의 아바타는 단추가 아님', () => {
        renderWithProviders(<ProfileHeader {...props} />)

        expect(screen.queryByRole('button', { name: '프로필 사진 바꾸기' })).not.toBeInTheDocument()
    })
})
