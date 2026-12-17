import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/axios'
import { renderWithProviders } from '../test/render'
import AdminJobsPage from './AdminJobsPage'

vi.mock('../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const ADMIN = { id: 1, username: 'admin', role: 'ADMIN' }

const run = (id, patch = {}) => ({
    id,
    job: 'CONCERT_SYNC',
    trigger: 'SCHEDULE',
    triggeredBy: null,
    status: 'SUCCEEDED',
    startedAt: '2026-12-02T05:30:00',
    finishedAt: '2026-12-02T05:42:00',
    summary: '목록 성공, 신규 3건',
    result: null,
    error: null,
    ...patch,
})

const job = (key, patch = {}) => ({
    job: key,
    label: key,
    group: 'EXTERNAL',
    schedule: '매일 05:30',
    nextRunAt: '2026-12-04T05:30:00',
    enabled: true,
    manual: { allowed: true, reason: null, availableAt: null },
    running: null,
    lastRun: run(10, { job: key }),
    lastSuccessAt: '2026-12-02T05:42:00',
    consecutiveFailures: 0,
    gauges: [],
    recentRuns: [],
    runs30d: { succeeded: 0, partial: 0, failed: 0, skipped: 0 },
    ...patch,
})

const USAGE_DATES = Array.from({ length: 14 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`)
const usageDays = (patch = {}) => USAGE_DATES.map((date) => ({ date, calls: 0, blocked: 0, ...patch[date] }))

const list = (jobs, setlistFm = {}) => ({
    jobs,
    external: {
        setlistFm: { configured: true, usedToday: 312, dailyLimit: 1000, pausedUntil: null, recentDays: usageDays(), ...setlistFm },
    },
})

function mockGet(listData, runs = { items: [run(10)] }) {
    api.get.mockImplementation((url) => {
        if (url === '/api/admin/jobs') return Promise.resolve({ data: listData })
        if (String(url).includes('/runs?')) return Promise.resolve({ data: runs })
        return Promise.reject(new Error(`unexpected ${url}`))
    })
}

describe('AdminJobsPage', () => {
    beforeEach(() => {
        api.get.mockReset()
        api.post.mockReset()
    })
    afterEach(() => vi.useRealTimers())

    it('구역별 행에 예약과 마지막 결과를 보이고 연속 실패는 빨간 글자로', async () => {
        mockGet(list([
            job('CONCERT_SYNC', {
                label: '공연 동기화(KOPIS)',
                lastRun: run(11, { status: 'FAILED', error: 'KopisException 400' }),
                consecutiveFailures: 2,
            }),
            job('CHART_SYNC', { label: '차트 동기화', enabled: false, nextRunAt: null, schedule: '매일 04:00' }),
            job('STATS_RETENTION', { label: '통계 보관 정리', group: 'CLEANUP', manual: null, schedule: '매일 03:50' }),
        ]))

        renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs', user: ADMIN })

        const external = await screen.findByRole('region', { name: '외부 데이터' })
        const concert = within(external).getByRole('button', { name: /공연 동기화\(KOPIS\)/ })
        expect(within(concert).getByText('실패 · 2회 연속')).toHaveAttribute('data-tone', 'danger')
        expect(within(external).getByRole('button', { name: /차트 동기화/ })).toHaveTextContent('매일 04:00 · 이 서버에서 꺼짐')
        expect(within(screen.getByRole('region', { name: '정리' })).getByRole('button', { name: /통계 보관 정리/ })).toBeInTheDocument()
        expect(screen.getByText('312')).toBeInTheDocument()
    })

    it('setlist.fm은 오늘 호출 게이지와 최근 14일 막대, 거절한 날을 보인다', async () => {
        mockGet(list([job('CHART_SYNC')], {
            usedToday: 870,
            recentDays: usageDays({
                '2026-12-10': { calls: 1000, blocked: 4 },
                '2026-12-12': { calls: 640, blocked: 0 },
                '2026-12-14': { calls: 870, blocked: 0 },
            }),
        }))

        renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs', user: ADMIN })

        const external = await screen.findByRole('region', { name: '외부 API' })
        expect(within(external).getByRole('meter', { name: '오늘 호출' }))
            .toHaveAttribute('aria-valuetext', '870회, 한도 1,000회의 87%, 한도에 가까움')
        expect(within(external).getByText('최근 14일 중 1일, 모두 4회를 한도·정지로 거절했습니다')).toBeInTheDocument()
        expect(within(external).getByRole('table', { name: /최근 14일/ })).toBeInTheDocument()
    })

    it('키가 없으면 게이지 없이 쓰지 않는다고만 보인다', async () => {
        mockGet(list([job('CHART_SYNC')], { configured: false, usedToday: 0 }))

        renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs', user: ADMIN })

        const external = await screen.findByRole('region', { name: '외부 API' })
        expect(within(external).getByText('키가 없어 쓰지 않습니다')).toBeInTheDocument()
        expect(within(external).queryByRole('meter')).not.toBeInTheDocument()
    })

    it('#작업으로 열면 그 행이 펼쳐지고 막힌 이유를 단추 옆에 보인다', async () => {
        mockGet(list([
            job('CONCERT_SYNC', {
                label: '공연 동기화(KOPIS)',
                manual: { allowed: false, reason: '30분 안에 실행한 작업입니다. 14:50부터 다시 실행할 수 있습니다.', availableAt: null },
                gauges: [{ label: '검수 대기 연결', value: 3, hint: '제안 단계라 공연 화면에 아직 보이지 않음' }],
            }),
        ]), { items: [run(10, { trigger: 'MANUAL', triggeredBy: { id: 1, username: 'haengguk' } })] })

        renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs#CONCERT_SYNC', user: ADMIN })

        const toggle = await screen.findByRole('button', { name: /공연 동기화/ })
        expect(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(await screen.findByText('수동 · haengguk')).toBeInTheDocument()
        expect(screen.getByText('검수 대기 연결')).toBeInTheDocument()
        expect(screen.getByText(/부터 기록한 1회 전부입니다/)).toBeInTheDocument()
        const runButton = screen.getByRole('button', { name: '지금 실행' })
        expect(runButton).toBeDisabled()
        expect(runButton).toHaveAccessibleDescription('30분 안에 실행한 작업입니다. 14:50부터 다시 실행할 수 있습니다.')
    })

    it('확인 대화상자를 거쳐 실행하고 목록을 다시 받는다', async () => {
        mockGet(list([job('CONCERT_SYNC', { label: '공연 동기화(KOPIS)' })]))
        api.post.mockResolvedValue({ data: { runId: 99 } })

        const { events } = renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs#CONCERT_SYNC', user: ADMIN })

        await events.click(await screen.findByRole('button', { name: '지금 실행' }))
        const dialog = screen.getByRole('dialog', { name: '공연 동기화를 지금 실행하시겠습니까?' })
        expect(dialog).toHaveTextContent('KOPIS 호출이 최대 500회')
        await events.click(within(dialog).getByRole('button', { name: '지금 실행' }))

        expect(api.post).toHaveBeenCalledWith('/api/admin/jobs/CONCERT_SYNC/runs')
        expect(await screen.findByText('공연 동기화를 시작했습니다.')).toBeInTheDocument()
        await waitFor(() => expect(api.get.mock.calls.filter(([url]) => url === '/api/admin/jobs')).toHaveLength(2))
    })

    it('주간 디깅은 생성 구역에 두고, 실행 확인에 외부 호출이 없다고 적는다', async () => {
        mockGet(list([
            job('CONCERT_SYNC', { label: '공연 동기화(KOPIS)' }),
            job('WEEKLY_DIG', { label: '주간 디깅 생성', group: 'GENERATE', schedule: '매주 월요일 06:00' }),
            job('STATS_RETENTION', { label: '통계 보관 정리', group: 'CLEANUP', manual: null, schedule: '매일 03:50' }),
        ]))

        const { events } = renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs#WEEKLY_DIG', user: ADMIN })

        const generate = await screen.findByRole('region', { name: '생성' })
        expect(within(generate).getByRole('button', { name: /주간 디깅 생성/ })).toHaveTextContent('매주 월요일 06:00')
        expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent))
            .toEqual(expect.arrayContaining(['외부 데이터', '생성', '정리']))
        await events.click(within(generate).getByRole('button', { name: '지금 실행' }))
        const dialog = screen.getByRole('dialog', { name: '주간 디깅 생성을 지금 실행하시겠습니까?' })
        expect(dialog).toHaveTextContent('외부 호출은 없고 한 번에 최대 500명입니다.')
    })

    it('취향 이웃 계산은 실행 확인에 외부 API 대신 계산 범위와 탈퇴 대기를 적는다', async () => {
        mockGet(list([
            job('TASTE_NEIGHBOR_SYNC', { label: '취향 이웃 계산', group: 'GENERATE', schedule: '매일 03:55' }),
        ]))

        const { events } = renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs#TASTE_NEIGHBOR_SYNC', user: ADMIN })

        const generate = await screen.findByRole('region', { name: '생성' })
        await events.click(within(generate).getByRole('button', { name: '지금 실행' }))
        const dialog = screen.getByRole('dialog', { name: '취향 이웃 계산을 지금 실행하시겠습니까?' })
        expect(dialog).toHaveTextContent('외부 호출은 없고, 계산하는 동안 회원 탈퇴 처리가 잠시 기다립니다.')
        expect(dialog).not.toHaveTextContent('외부 API를 호출합니다.')
    })

    it('서버가 막으면 그 이유를 대화상자에 보인다', async () => {
        mockGet(list([job('CONCERT_SYNC', { label: '공연 동기화(KOPIS)' })]))
        api.post.mockRejectedValue({ response: { status: 409, data: { code: 'CONFLICT', message: '실행 중입니다. 끝난 뒤에 다시 실행할 수 있습니다.' } } })

        const { events } = renderWithProviders(<AdminJobsPage />, { route: '/admin/jobs#CONCERT_SYNC', user: ADMIN })

        await events.click(await screen.findByRole('button', { name: '지금 실행' }))
        const dialog = screen.getByRole('dialog')
        await events.click(within(dialog).getByRole('button', { name: '지금 실행' }))

        expect(await within(dialog).findByRole('alert')).toHaveTextContent('실행 중입니다. 끝난 뒤에 다시 실행할 수 있습니다.')
    })

    it('실행 중인 작업은 5초마다 다시 읽고 끝나면 토스트로 알린다', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true })
        const running = run(50, { status: 'RUNNING', finishedAt: null, startedAt: '2026-12-03T05:30:00' })
        mockGet(list([job('CONCERT_SYNC', { label: '공연 동기화(KOPIS)', running })]))
        const fallback = api.get.getMockImplementation()
        api.get.mockImplementation((url) => (url === '/api/admin/jobs/runs/50'
            ? Promise.resolve({ data: { ...running, status: 'SUCCEEDED', finishedAt: '2026-12-03T05:40:00' } })
            : fallback(url)))

        renderWithProviders(<AdminJobsPage />, {
            route: '/admin/jobs',
            user: ADMIN,
            userEventOptions: { advanceTimers: vi.advanceTimersByTime },
        })

        expect(await screen.findByText(/실행 중 ·/)).toBeInTheDocument()
        await act(async () => {
            await vi.advanceTimersByTimeAsync(5000)
        })

        expect(await screen.findByText('공연 동기화 실행이 끝났습니다. 결과는 성공입니다.')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/admin/jobs/runs/50', { background: true })
    })
})
