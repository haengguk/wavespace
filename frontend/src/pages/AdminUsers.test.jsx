import { screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminUsersPage from './AdminUsersPage'
import AdminUserDetailPage from './AdminUserDetailPage'
import AdminAuditPage from './AdminAuditPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }

const row = (id, patch = {}) => ({
    id,
    username: `user${id}`,
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-11-30T10:00:00',
    signupMethod: 'GOOGLE',
    lastVisitDate: null,
    reviewCount: 12,
    postCount: 3,
    reportsReceived: 1,
    suspendedUntil: null,
    ...patch,
})

const auditItem = (id, patch = {}) => ({
    id,
    createdAt: '2026-12-03T14:20:00',
    admin: { id: 1, username: 'admin' },
    action: 'USER_SUSPEND',
    target: { type: 'USER', id: 7, path: '/admin/users/7', label: 'someone', deleted: false },
    subjectUser: { id: 7, username: 'someone' },
    note: '도배',
    details: { days: 7, until: '2026-12-10T14:20:00' },
    ...patch,
})

const detail = (patch = {}) => ({
    id: 7,
    username: 'someone',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2026-11-30T10:00:00',
    signupMethod: 'GOOGLE',
    withdrawnAt: null,
    suspendedUntil: null,
    suspensionReason: null,
    account: { emailMasked: 'so***@gmail.com', emailVerified: true, hasPassword: false, identities: [], onboardedAt: null, termsAgreedAt: null, activeSessions: 2 },
    visits: { lastVisitDate: '2026-12-02', from: '2026-06-08', to: '2026-12-03', dates: ['2026-12-01', '2026-12-02'], visitsSince: '2026-11-20' },
    activity: { reviews: 4, posts: 1, comments: 2, lists: 0, listens: 0, followers: 3, following: 5 },
    // 12주, 오래된 주부터. 마지막 주에만 평가 2·댓글 1
    weeklyActivity: Array.from({ length: 12 }, (_, index) => ({
        weekStart: new Date(Date.UTC(2026, 8, 14 + index * 7)).toISOString().slice(0, 10),
        reviews: index === 11 ? 2 : 0,
        posts: 0,
        comments: index === 11 ? 1 : 0,
        lists: 0,
        listens: 0,
        followers: 0,
    })),
    digActions: { save: 2, skip: 1, rate: 0 },
    recentWritings: [],
    reports: { received: 0, hidden: 0, dismissed: 0, recent: [] },
    auditLogs: [],
    ...patch,
})

describe('AdminUsersPage', () => {
    beforeEach(() => api.get.mockReset())

    it('주소 조건으로 요청하고 행 전체가 상세 링크', async () => {
        api.get.mockResolvedValue({
            data: {
                items: [row(7, { status: 'SUSPENDED', suspendedUntil: '2026-12-10T10:00:00', lastVisitDate: '2026-12-02', recentVisits: ['2026-11-30', '2026-12-02'] })],
                page: 0,
                size: 20,
                totalElements: 1,
                totalPages: 1,
                visits: { from: '2026-11-04', to: '2026-12-03', since: '2026-11-20' },
            },
        })

        renderWithProviders(<AdminUsersPage />, { route: '/admin/users?status=SUSPENDED&sort=REPORTS', user: ADMIN })

        const link = await screen.findByRole('link', { name: /user7/ })
        expect(link).toHaveAttribute('href', '/admin/users/7')
        expect(within(link).getByText('정지 중 · 12월 10일까지')).toBeInTheDocument()
        expect(within(link).getByText(', 최근 30일 중 2일 방문')).toBeInTheDocument()
        expect(api.get.mock.calls[0][0]).toBe('/api/admin/users?status=SUSPENDED&sort=REPORTS&page=0&size=20')
    })

    it('검색 결과가 없으면 검색어와 지우기', async () => {
        api.get.mockResolvedValue({ data: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, visits: { from: '2026-11-04', to: '2026-12-03', since: null } } })

        renderWithProviders(<AdminUsersPage />, { route: '/admin/users?q=nobody', user: ADMIN })

        expect(await screen.findByText('‘nobody’와 맞는 회원이 없습니다')).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '검색어 지우기' })).toBeInTheDocument()
    })
})

describe('AdminUserDetailPage', () => {
    beforeEach(() => api.get.mockReset())

    const renderDetail = (data, user = ADMIN) => {
        api.get.mockResolvedValue({ data })
        return renderWithProviders(
            <Routes><Route path="/admin/users/:userId" element={<AdminUserDetailPage />} /></Routes>,
            { route: '/admin/users/7', user },
        )
    }

    it('활동 중인 회원은 로그아웃·정지 동작과 방문 요약', async () => {
        renderDetail(detail())

        expect(await screen.findByRole('heading', { level: 1, name: 'someone' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '모든 기기에서 로그아웃' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '이용 정지' })).toBeInTheDocument()
        expect(screen.getByText('14일 중 2일 방문')).toBeInTheDocument()
        expect(screen.getByText('· 최근 30일 2일', { exact: false })).toBeInTheDocument()
        expect(screen.getByText('월별 방문한 날: 11월 0일, 12월 2일')).toBeInTheDocument()
        expect(screen.getByText('받은 신고가 없습니다')).toBeInTheDocument()
        // 합계 카드, 팔로잉은 팔로워 카드 아래 한 줄
        expect(screen.getAllByText('평가·리뷰').length).toBeGreaterThan(0)
        expect(screen.getByText('팔로잉 5명')).toBeInTheDocument()
        expect(screen.getByText('3곡 · 담음 2/3')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: '주별 작성' })).toBeInTheDocument()
        expect(screen.getByText('최근 12주 3개')).toBeInTheDocument()
    })

    it('탈퇴 회원은 동작 대신 안내 한 줄', async () => {
        renderDetail(detail({ status: 'WITHDRAWN', username: 'deleted-7', withdrawnAt: '2026-12-01T09:00:00' }))

        expect(await screen.findByText('2026.12.01에 탈퇴한 회원입니다. 기록만 볼 수 있습니다.')).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '이용 정지' })).not.toBeInTheDocument()
    })

    it('정지는 사유 없이 보내지 않음', async () => {
        const { events: user } = renderDetail(detail())

        await user.click(await screen.findByRole('button', { name: '이용 정지' }))
        await user.click(screen.getByRole('button', { name: '정지하기' }))

        expect(screen.getByText('정지 사유를 입력해 주세요.')).toBeInTheDocument()
        expect(api.post).not.toHaveBeenCalled()
    })

    it.each([
        ['7일', { days: 7, reason: '도배' }, '2026-12-22T10:00:00'],
        ['무기한', { days: null, reason: '도배' }, '9999-12-31T00:00:00'],
    ])('정지(%s)는 고른 기간과 사유를 보내고 상세를 다시 읽음', async (period, payload, suspendedUntil) => {
        api.post.mockReset().mockResolvedValue({ data: { suspendedUntil } })
        const { events: user } = renderDetail(detail())

        await user.click(await screen.findByRole('button', { name: '이용 정지' }))
        const dialog = within(screen.getByRole('dialog'))
        await user.click(dialog.getByRole('radio', { name: period }))
        await user.type(dialog.getByLabelText(/정지 사유/), ' 도배 ')
        await user.click(dialog.getByRole('button', { name: '정지하기' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/users/7/suspension', payload)
        expect(await screen.findByText(/정지했습니다\./)).toBeInTheDocument()
        await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('정지 중인 회원은 확인을 거쳐 정지를 해제', async () => {
        api.delete.mockReset().mockResolvedValue({})
        const { events: user } = renderDetail(detail({ status: 'SUSPENDED', suspendedUntil: '9999-12-31T00:00:00', suspensionReason: '도배' }))

        await user.click(await screen.findByRole('button', { name: '정지 해제' }))
        expect(api.delete).not.toHaveBeenCalled()
        await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '정지 해제' }))

        expect(api.delete).toHaveBeenCalledWith('/api/admin/users/7/suspension')
        expect(await screen.findByText('정지를 해제했습니다.')).toBeInTheDocument()
    })

    it.each([
        ['메모를 적으면 앞뒤 빈칸을 빼고', ' 분실 신고 ', '분실 신고'],
        ['메모가 없으면 null로', '', null],
    ])('모든 기기에서 로그아웃: %s 보냄', async (_, typed, note) => {
        api.post.mockReset().mockResolvedValue({})
        const { events: user } = renderDetail(detail())

        await user.click(await screen.findByRole('button', { name: '모든 기기에서 로그아웃' }))
        const dialog = within(screen.getByRole('dialog'))
        if (typed) await user.type(dialog.getByLabelText(/메모/), typed)
        await user.click(dialog.getByRole('button', { name: '로그아웃' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/users/7/sessions/revoke', { note })
        expect(await screen.findByText('모든 기기에서 로그아웃했습니다.')).toBeInTheDocument()
    })

    it('조치하지 못하면 대화상자를 연 채 서버 안내를 보임', async () => {
        api.post.mockReset().mockRejectedValue({ response: { data: { message: '관리자는 정지할 수 없습니다.' } } })
        const { events: user } = renderDetail(detail())

        await user.click(await screen.findByRole('button', { name: '이용 정지' }))
        const dialog = within(screen.getByRole('dialog'))
        await user.type(dialog.getByLabelText(/정지 사유/), '도배')
        await user.click(dialog.getByRole('button', { name: '정지하기' }))

        expect(await dialog.findByText('관리자는 정지할 수 없습니다.')).toBeInTheDocument()
        expect(dialog.getByRole('button', { name: '정지하기' })).toBeEnabled()
        expect(api.get).toHaveBeenCalledTimes(1)
    })

    it('사진이 있는 회원만 사진 삭제가 보이고, 사유를 받아 지운 뒤 다시 읽음', async () => {
        api.post.mockReset()
        api.post.mockResolvedValue({})
        const { events: user } = renderDetail(detail({ avatarPath: 'avatars/7/a.jpg' }))

        await user.click(await screen.findByRole('button', { name: '사진 삭제' }))
        const dialog = screen.getByRole('dialog')
        await user.click(within(dialog).getByRole('button', { name: '사진 삭제' }))
        expect(within(dialog).getByText('삭제 사유를 입력해 주세요.')).toBeInTheDocument()
        expect(api.post).not.toHaveBeenCalled()

        await user.type(within(dialog).getByLabelText(/삭제 사유/), '부적절한 사진')
        await user.click(within(dialog).getByRole('button', { name: '사진 삭제' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/users/7/avatar/remove', { reason: '부적절한 사진' })
        await vi.waitFor(() => expect(api.get).toHaveBeenCalledTimes(2))
    })

    it('사진이 없으면 사진 삭제 동작이 없음', async () => {
        renderDetail(detail())

        expect(await screen.findByRole('button', { name: '이용 정지' })).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '사진 삭제' })).not.toBeInTheDocument()
    })

    it('없는 회원은 404', async () => {
        api.get.mockImplementation((url) => (String(url).startsWith('/api/admin/users/')
            ? Promise.reject(Object.assign(new Error('not found'), { response: { status: 404 } }))
            : Promise.resolve({ data: [] })))
        renderWithProviders(
            <Routes><Route path="/admin/users/:userId" element={<AdminUserDetailPage />} /></Routes>,
            { route: '/admin/users/999', user: ADMIN },
        )

        expect(await screen.findByRole('heading', { level: 1, name: /찾을 수 없/ })).toBeInTheDocument()
    })
})

describe('AdminAuditPage', () => {
    beforeEach(() => api.get.mockReset())

    it('날짜별로 묶고 회원 조건은 지울 수 있는 칩', async () => {
        api.get.mockResolvedValue({ data: { items: [auditItem(2), auditItem(1, { createdAt: '2026-12-02T09:05:00' })], nextCursor: null, admins: [{ id: 1, username: 'admin' }] } })

        renderWithProviders(<AdminAuditPage />, { route: '/admin/audit?subject=7', user: ADMIN })

        expect(await screen.findByRole('heading', { level: 2, name: '12월 3일 목요일' })).toBeInTheDocument()
        expect(screen.getByRole('heading', { level: 2, name: '12월 2일 수요일' })).toBeInTheDocument()
        expect(screen.getByRole('button', { name: '회원 someone 조건 지우기' })).toBeInTheDocument()
        expect(api.get.mock.calls[0][0]).toBe('/api/admin/audit-logs?size=30&subject=7')
    })

    it('다음 커서가 있으면 더 보기로 이어 붙임', async () => {
        api.get
            .mockResolvedValueOnce({ data: { items: [auditItem(5)], nextCursor: 5, admins: [] } })
            .mockResolvedValueOnce({ data: { items: [auditItem(4, { note: '두 번째' })], nextCursor: null, admins: null } })

        const { events: user } = renderWithProviders(<AdminAuditPage />, { route: '/admin/audit', user: ADMIN })

        await user.click(await screen.findByRole('button', { name: '더 보기' }))

        expect(await screen.findByText('사유: 두 번째')).toBeInTheDocument()
        expect(api.get.mock.calls[1][0]).toBe('/api/admin/audit-logs?size=30&before=5')
        expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
    })
})
