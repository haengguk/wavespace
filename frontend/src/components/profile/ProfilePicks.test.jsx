import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import { renderWithProviders } from '../../test/render'
import ProfilePicks from './ProfilePicks'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), put: vi.fn() } }))

const PICKS = [
    { position: 1, type: 'ALBUM', itunesId: 101, title: 'Parachutes', artist: 'Coldplay', imageUrl: null },
    { position: 2, type: 'SONG', itunesId: 202, title: 'Yellow', artist: 'Coldplay', imageUrl: null },
]

describe('ProfilePicks 편집 모드 토글', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.get.mockResolvedValue({ data: PICKS })
    })

    it('본인 프로필 기본 상태에서는 편집 컨트롤을 숨기고 편집 단추로 토글함', async () => {
        const { events } = renderWithProviders(<ProfilePicks userId={1} editable />)

        expect(await screen.findByText('Parachutes')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Parachutes 바꾸기' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'Parachutes 빼기' })).toBeNull()

        // 이름(편집↔완료)이 상태를 알리므로 눌림 상태를 겹쳐 알리지 않음
        expect(screen.getByRole('button', { name: '편집' })).not.toHaveAttribute('aria-pressed')
        await events.click(screen.getByRole('button', { name: '편집' }))
        expect(screen.getByRole('button', { name: '완료' })).not.toHaveAttribute('aria-pressed')
        expect(screen.getByRole('button', { name: 'Parachutes 바꾸기' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Parachutes 빼기' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Parachutes 편집 옵션 열기' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '완료' }))
        expect(screen.getByRole('button', { name: '편집' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Parachutes 바꾸기' })).toBeNull()
    })

    it('다른 회원 프로필에서는 편집 단추를 노출하지 않음', async () => {
        renderWithProviders(<ProfilePicks userId={2} />)

        expect(await screen.findByText('Parachutes')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '편집' })).toBeNull()
    })
})
