import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import ReportButton from './ReportButton'

vi.mock('../../api/axios', () => ({ default: { post: vi.fn() } }))

const reportDialog = () => screen.getByText('콘텐츠 신고').closest('dialog')

describe('ReportButton', () => {
    it('아무것도 고르지 않았으면 바로 닫히고, 사유를 고른 뒤에는 확인을 거쳐 닫힘', async () => {
        const { events } = renderWithProviders(<ReportButton targetType="REVIEW" targetId={1} />, { user: { id: 1, username: 'me' } })

        await events.click(screen.getByRole('button', { name: '신고' }))
        await events.click(screen.getByRole('button', { name: '취소' }))
        await waitFor(() => expect(screen.queryByText('콘텐츠 신고')).toBeNull())
        expect(screen.queryByRole('heading', { name: '신고를 그만두시겠습니까?' })).toBeNull()

        await events.click(screen.getByRole('button', { name: '신고' }))
        await events.click(screen.getByRole('radio', { name: '광고·도배' }))
        await events.click(screen.getByRole('button', { name: '취소' }))
        expect(screen.getByRole('heading', { name: '신고를 그만두시겠습니까?' })).toBeInTheDocument()

        await events.click(screen.getByRole('button', { name: '계속 쓰기' }))
        expect(reportDialog().open).toBe(true)
        expect(screen.getByRole('radio', { name: '광고·도배' })).toBeChecked()

        await events.click(screen.getByRole('button', { name: '취소' }))
        await events.click(screen.getByRole('button', { name: '버리고 닫기' }))
        await waitFor(() => expect(screen.queryByText('콘텐츠 신고')).toBeNull())
    })
})
