import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../../../api/axios'
import { renderWithProviders } from '../../../test/render'
import AuditSummary from './AuditSummary'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn() } }))

const OPEN_KEY = 'wavespace_admin_audit_summary'
const DATES = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']
const ACTIONS = ['REPORT_HIDE', 'REPORT_DISMISS', 'CONTENT_HIDE', 'USER_SUSPEND', 'USER_SUSPENSION_LIFT', 'USER_SESSIONS_REVOKE',
    'USER_AVATAR_REMOVE', 'JOB_RUN', 'ARTIST_MEDIA_SET', 'ARTIST_MEDIA_RELEASE']
const VALUES = { REPORT_HIDE: [0, 0, 0, 0, 2], CONTENT_HIDE: [1], USER_SUSPEND: [0, 1] }

const audit = (patch = {}) => ({
    generatedAt: '2026-12-16T14:20:00',
    range: { days: 7, from: '2026-12-10', to: '2026-12-16', previousFrom: '2026-12-03' },
    unit: 'DAY',
    total: { value: 3, previous: 1 },
    suspensions: { value: 1, previous: 1 },
    sessionRevokes: { value: 0, previous: 0 },
    actions: ACTIONS.map((action) => ({ action, points: DATES.map((date, index) => ({ date, value: VALUES[action]?.[index] ?? 0 })) })),
    ...patch,
})

describe('AuditSummary', () => {
    beforeEach(() => {
        api.get.mockReset()
        localStorage.setItem(OPEN_KEY, 'open')
    })
    afterEach(() => localStorage.removeItem(OPEN_KEY))

    it('조치·정지·로그아웃 수와 기간 안에 있었던 조치만 줄로 보인다', async () => {
        api.get.mockResolvedValue({ data: audit() })
        renderWithProviders(<AuditSummary />)

        expect(await screen.findByText('모든 기기 로그아웃')).toBeInTheDocument()
        expect(api.get).toHaveBeenCalledWith('/api/admin/stats/audit?range=30', expect.anything())
        const table = screen.getByRole('table', { name: /조치 구성 칸별 값/ })
        const rows = within(table).getAllByRole('row').slice(1).map((row) => row.firstChild.textContent)
        expect(rows).toEqual(['신고 숨김', '직접 숨김', '정지'])
    })

    it('기록이 없으면 격자 대신 문구', async () => {
        api.get.mockResolvedValue({ data: audit({ total: { value: 0, previous: 0 }, actions: ACTIONS.map((action) => ({ action, points: DATES.map((date) => ({ date, value: 0 })) })) }) })
        renderWithProviders(<AuditSummary />)

        expect(await screen.findByText('이 기간에 남은 관리 기록이 없습니다')).toBeInTheDocument()
    })
})
