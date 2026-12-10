import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import ProfileEditPage from './ProfileEditPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } }))

describe('ProfileEditPage 불러오기 오류', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('내 정보를 못 받으면 화면 h1은 그대로 두고 오류 상자를 alert로 알림', async () => {
        api.get.mockRejectedValue(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
        renderWithProviders(<ProfileEditPage />, { route: '/profile/edit', user: { id: 1, username: 'june' } })

        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent('내 정보를 불러오지 못했습니다')
        expect(alert).toContainElement(screen.getByRole('button', { name: '다시 시도' }))
        expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual(['프로필 수정'])
    })
})
