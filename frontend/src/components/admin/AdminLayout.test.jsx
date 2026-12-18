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
    it('모든 탭 본문은 탭 줄과 같은 폭, 대시보드 탭이 앞에 모이고 표·목록 탭이 뒤', () => {
        const dig = renderAt('/admin/dig')
        expect(screen.getByRole('link', { name: '디깅' })).toHaveAttribute('aria-current', 'page')
        expect(screen.getByText('디깅 본문').parentElement).toHaveClass('max-w-[1200px]')
        dig.unmount()

        renderAt('/admin/users')
        expect(screen.getByRole('link', { name: '회원' })).toHaveAttribute('aria-current', 'page')
        expect(screen.getByText('회원 본문').parentElement).toHaveClass('max-w-[1200px]')
        expect(screen.getAllByRole('link').map((link) => link.textContent).slice(0, 5)).toEqual(['개요', '디깅', '콘텐츠', '카탈로그', '신고'])
    })

    it('콘솔 전체를 관리자 색 범위로 감싸고, 구분선은 대시보드와 운영 탭 사이 하나이며 낭독기에는 숨김', () => {
        const { container } = renderAt('/admin')
        const nav = screen.getByRole('navigation', { name: '관리 메뉴' })

        expect(nav.parentElement).toHaveClass('mb-admin-theme', 'min-h-dvh')
        expect(nav.parentElement).toContainElement(screen.getByText('개요 본문'))
        const dividers = container.querySelectorAll('li[aria-hidden="true"]')
        expect(dividers).toHaveLength(1)
        expect(dividers[0].previousElementSibling).toHaveTextContent('카탈로그')
        expect(dividers[0].nextElementSibling).toHaveTextContent('신고')
    })

    it('신고 배지처럼 늦게 들어온 칸에 밀려 지금 탭이 가려지면 다시 보이게 넘김', () => {
        const callbacks = []
        vi.stubGlobal('ResizeObserver', class {
            constructor(callback) { callbacks.push(callback) }
            observe() {}
            disconnect() {}
        })
        try {
            renderAt('/admin/users')
            const list = screen.getByRole('navigation', { name: '관리 메뉴' }).querySelector('ul')
            // 180px 줄에 60px 탭 아홉 개. 처음 맞춘 뒤 칸이 밀려 '회원'(여섯째)이 오른쪽 밖으로 나간 상황
            setGeometry(list, { clientWidth: 180, scrollWidth: 540, scrollLeft: 0 })
            screen.getAllByRole('link').forEach((link, index) => setGeometry(link, { offsetLeft: index * 60, offsetWidth: 60 }))

            callbacks.forEach((callback) => callback([]))

            expect(list.scrollLeft).toBe(180)
        } finally {
            vi.unstubAllGlobals()
        }
    })
})

const setGeometry = (element, props) => {
    Object.entries(props).forEach(([key, value]) => {
        Object.defineProperty(element, key, { configurable: true, writable: true, value })
    })
}
