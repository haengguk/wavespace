import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminOverviewPage from './AdminOverviewPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }
const RANGE = { days: 30, from: '2026-11-04', to: '2026-12-03', previousFrom: '2026-10-05' }
const count = (value, previous) => ({ value, previous })

const overview = (attention) => ({
    generatedAt: '2026-12-03T14:20:00',
    range: RANGE,
    visitsSince: '2026-11-20',
    members: { total: 42, suspended: 1, withdrawnInRange: 0 },
    kpis: {
        signups: count(5, 3),
        visitors: { value: 23, previous: null, dailyAverage: 4.2, stickiness: null },
        reviews: { value: 31, previous: 20, withText: 12 },
        posts: count(6, 4),
        comments: count(18, 9),
    },
    reports: { receivedInRange: 3, handledTargetsInRange: 1, medianHandlingMinutes: null },
    attention,
})

const series = () => Object.fromEntries(['signups', 'visitors', 'reviews', 'posts', 'comments', 'lists', 'listens', 'follows']
    .map((key) => [key, [{ date: '2026-12-02', value: 0 }, { date: '2026-12-03', value: 1 }]]))

const hours = () => Array.from({ length: 7 }, (_, day) => Array.from({ length: 24 }, (_, hour) => (day === 1 && hour === 21 ? 3 : day === 4 && hour === 9 ? 1 : 0)))

const responses = (attention) => ({
    '/api/admin/stats/overview': overview(attention),
    '/api/admin/stats/trends': { generatedAt: '2026-12-03T14:20:00', range: RANGE, unit: 'DAY', visitsSince: '2026-11-20', series: series() },
    '/api/admin/stats/engagement': {
        generatedAt: '2026-12-03T14:20:00',
        range: RANGE,
        reviewTargets: [{ key: 'SONG', count: 3 }, { key: 'ALBUM', count: 1 }, { key: 'ARTIST', count: 0 }],
        ratingDistribution: [{ ratingHalf: 8, count: 2 }],
        signupMethods: [{ key: 'PASSWORD', count: 4 }],
        preferredGenres: [],
        funnel: { signups: 5, verified: 5, onboarded: 4, rated: 2, followed: 1, returnEligible: 1, returned: 1 },
        activeMembers: [{ id: 7, username: 'listener', activityCount: 12 }],
        recentSignups: [],
    },
    '/api/admin/stats/activity-hours': { generatedAt: '2026-12-03T14:20:00', range: RANGE, cells: hours(), total: 4 },
    '/api/admin/stats/retention': { generatedAt: '2026-12-03T14:20:00', weeks: 8, visitsSince: '2026-11-20', cohorts: [] },
})

function respond(attention) {
    const table = responses(attention)
    api.get.mockImplementation((url) => {
        if (url.startsWith('/api/genres')) return Promise.resolve({ data: [] })
        const data = table[url.split('?')[0]]
        return data ? Promise.resolve({ data }) : Promise.reject(new Error(`unexpected ${url}`))
    })
}

describe('AdminOverviewPage', () => {
    beforeEach(() => {
        api.get.mockReset()
    })

    it('할 일이 없으면 카드 대신 한 줄, 지표 칸은 증감 색 없이 이전 기간 대비 문장', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        expect(await screen.findByText('지금 확인할 일이 없습니다')).toBeInTheDocument()
        expect(screen.getByText('12월 3일 14:20 기준')).toBeInTheDocument()
        expect(screen.getByText(/이전 30일 3명보다 2명 늘어남/)).toBeInTheDocument()
        expect(screen.getByRole('link', { name: /listener/ })).toHaveAttribute('href', '/admin/users/7')
    })

    it('KPI 6장: 응답에만 있던 한 줄 평 비율·하루 평균과 추이 합계로 센 리스트·들은 기록', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        const cards = await screen.findAllByRole('button', { expanded: false })
        const kpis = cards.filter((card) => card.getAttribute('aria-controls') === 'admin-kpi-trend')
        expect(kpis).toHaveLength(6)
        expect(screen.getByText('한 줄 평 39%')).toBeInTheDocument()
        expect(screen.getByText('하루 평균 4.2명')).toBeInTheDocument()
        expect(screen.getByText('글 6 · 댓글 18')).toBeInTheDocument()
        expect(await screen.findByRole('button', { name: /^리스트\s*1/ })).toBeInTheDocument()
    })

    it('KPI 카드를 누르면 그 지표의 큰 추이를 펼치고, 다시 누르면 접음', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        const { events } = renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        const card = await screen.findByRole('button', { name: /^글·댓글/ })
        await screen.findByRole('img', { name: /콘텐츠 생성/ })
        await events.click(card)
        expect(card).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByRole('heading', { name: '글·댓글 추이' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: /글·댓글: 최근 30일 동안 2개, 가장 많은 날 12월 3일 2개/ })).toBeInTheDocument()

        await events.click(card)
        expect(card).toHaveAttribute('aria-expanded', 'false')
        expect(screen.queryByRole('heading', { name: '글·댓글 추이' })).not.toBeInTheDocument()
    })

    it('회원 수 변화는 지금 회원에서 기간 가입을 빼고 탈퇴를 더해 기간 초를 셈', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        expect(await screen.findByRole('img', { name: '회원 수 변화: 기간 초 37명, 가입 +5명, 탈퇴 0명, 지금 42명' })).toBeInTheDocument()
        expect(screen.getByText('지금 회원에 정지 중 1명 포함')).toBeInTheDocument()
    })

    it('가입 퍼널은 가장 많이 빠진 단계를 해석 줄로, 활동 시간대는 가장 많은 때를 해석 줄로', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        expect(await screen.findByRole('img', { name: /^가입 퍼널: 가입 5명, 인증 5명\(직전 대비 5\/5\), 온보딩 4명/ })).toBeInTheDocument()
        expect(screen.getByText('첫 평가 단계에서 가장 많이 빠집니다 (4명 중 2명 통과)')).toBeInTheDocument()
        expect(await screen.findByText('가장 많은 때는 화요일 21시 (3건)')).toBeInTheDocument()
        expect(screen.getByRole('img', { name: /요일·시간별 활동: 합계 4건/ })).toBeInTheDocument()
    })

    it('구성: 가입 경로 도넛은 없는 경로도 0으로, 평가 대상은 두꺼운 세그먼트 막대', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        expect(await screen.findByRole('img', { name: '가입 경로: 합계 4명, 이메일 4명 4/4, 구글 0명 0/4, 네이버 0명 0/4, 카카오 0명 0/4' })).toBeInTheDocument()
        expect(screen.getByRole('img', { name: '평가 대상: 곡 3개 3/4, 앨범 1개 1/4' })).toBeInTheDocument()
        const table = screen.getByRole('table', { name: '평가 대상 구성' })
        expect(within(table).getByRole('rowheader', { name: '아티스트' })).toBeInTheDocument()
    })

    it('처리 대기 신고가 있으면 신고 화면으로 가는 행', async () => {
        respond({ pendingReportTargets: 2, oldestPendingReportAt: '2026-12-01T14:20:00', failingJobs: [{ job: 'CONCERT_SYNC', consecutiveFailures: 2 }] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        const reports = await screen.findByRole('link', { name: /처리 대기 신고 2건.*가장 오래된 신고 2일 전/ })
        expect(reports).toHaveAttribute('href', '/admin/reports')
        expect(screen.getByRole('link', { name: /공연 동기화 2회 연속 실패/ })).toHaveAttribute('href', '/admin/jobs#CONCERT_SYNC')
    })

    it('주소의 range로 기간을 정해 요청', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin?range=7', user: ADMIN })

        expect(await screen.findByRole('radio', { name: '7일' })).toHaveAttribute('aria-checked', 'true')
        const urls = api.get.mock.calls.map(([url]) => url)
        expect(urls).toContain('/api/admin/stats/overview?range=7')
        expect(urls).toContain('/api/admin/stats/retention?weeks=8')
    })

    it('한 API가 실패하면 그 API를 쓰는 카드마다 다시 시도를 두되 경고는 한 번만 읽힘', async () => {
        respond({ pendingReportTargets: 0, oldestPendingReportAt: null, failingJobs: [] })
        const answered = api.get.getMockImplementation()
        api.get.mockImplementation((url) => (url.startsWith('/api/admin/stats/engagement')
            ? Promise.reject(Object.assign(new Error('fail'), { response: { status: 500 } }))
            : answered(url)))

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        expect(await screen.findByText('가입 경로를 불러오지 못했습니다.')).toBeInTheDocument()
        expect(screen.getByText('선호 장르를 불러오지 못했습니다.')).toBeInTheDocument()
        expect(screen.getByText('회원 목록을 불러오지 못했습니다.')).toBeInTheDocument()
        expect(screen.getAllByRole('button', { name: '다시 시도' }).length).toBeGreaterThanOrEqual(5)
        expect(screen.getAllByRole('alert')).toHaveLength(1)
    })

    it('API가 403이면 관리 화면 대신 404', async () => {
        api.get.mockImplementation((url) => {
            if (url.startsWith('/api/genres')) return Promise.resolve({ data: [] })
            return Promise.reject(Object.assign(new Error('forbidden'), { response: { status: 403 } }))
        })

        renderWithProviders(<AdminOverviewPage />, { route: '/admin', user: ADMIN })

        expect(await screen.findByRole('heading', { level: 1, name: /찾을 수 없/ })).toBeInTheDocument()
    })
})
