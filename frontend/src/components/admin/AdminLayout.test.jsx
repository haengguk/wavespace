import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import AdminLayout from './AdminLayout'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(() => Promise.resolve({ data: { pendingTargets: 0 } })), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }

const renderAt = (route) => renderWithProviders(
    <Routes>
        <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<p>개요 본문</p>} />
            <Route path="dig" element={<p>디깅 본문</p>} />
            <Route path="catalog" element={<p>카탈로그 본문</p>} />
            <Route path="users" element={<p>회원 본문</p>} />
        </Route>
    </Routes>,
    { route, user: ADMIN },
)

describe('AdminLayout', () => {
    it('대시보드 탭(개요·디깅·콘텐츠·카탈로그)은 본문을 탭 줄 폭 그대로, 표 탭은 960px로 좁힘', () => {
        const { unmount } = renderAt('/admin')
        expect(screen.getByText('개요 본문').parentElement).not.toHaveClass('max-w-[960px]')
        unmount()

        const dig = renderAt('/admin/dig')
        expect(screen.getByText('디깅 본문').parentElement).not.toHaveClass('max-w-[960px]')
        expect(screen.getByRole('link', { name: '디깅' })).toHaveAttribute('aria-current', 'page')
        dig.unmount()

        const catalog = renderAt('/admin/catalog')
        expect(screen.getByText('카탈로그 본문').parentElement).not.toHaveClass('max-w-[960px]')
        expect(screen.getByRole('link', { name: '카탈로그' })).toHaveAttribute('aria-current', 'page')
        // 대시보드 탭이 앞에 모이고 표·목록 탭이 뒤
        expect(screen.getAllByRole('link').map((link) => link.textContent).slice(0, 5)).toEqual(['개요', '디깅', '콘텐츠', '카탈로그', '신고'])
        catalog.unmount()

        renderAt('/admin/users')
        expect(screen.getByText('회원 본문').parentElement).toHaveClass('max-w-[960px]')
    })
})
