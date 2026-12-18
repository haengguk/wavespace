import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../../test/render'
import { loadQuickReviewDialog, preloadQuickReview } from '../../utils/quickReview'
import HomeComposer from './HomeComposer'

vi.mock('../../utils/quickReview', () => {
    const StubDialog = ({ onClose }) => (
        <div role="dialog" aria-label="곡·앨범 평가">
            <button type="button" onClick={onClose}>닫기</button>
        </div>
    )
    return {
        loadQuickReviewDialog: vi.fn(() => Promise.resolve({ default: StubDialog })),
        preloadQuickReview: vi.fn(),
    }
})

const USER = { id: 1, username: 'alice' }

describe('HomeComposer', () => {
    it('홈에 들어왔을 때는 평가 창 조각을 받지 않음', () => {
        renderWithProviders(<HomeComposer username="alice" />, { user: USER })

        expect(screen.getByRole('button', { name: '방금 들은 곡 평가하기 바로 평가하기' })).toBeInTheDocument()
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/[?]$/)
        const newList = screen.getByRole('link', { name: '새 리스트 만들기' })
        expect(newList).toHaveAttribute('href', '/lists/new')
        expect(newList).toHaveClass('hidden', 'lg:inline-flex')
        expect(loadQuickReviewDialog).not.toHaveBeenCalled()
        expect(preloadQuickReview).not.toHaveBeenCalled()
    })

    it('포인터나 초점이 오면 미리 받음', () => {
        renderWithProviders(<HomeComposer username="alice" />, { user: USER })
        const rate = screen.getByRole('button', { name: '방금 들은 곡 평가하기 바로 평가하기' })

        fireEvent.pointerEnter(rate)
        fireEvent.focus(rate)

        expect(preloadQuickReview).toHaveBeenCalledTimes(2)
    })

    it('누르면 평가 창을 받아 열고 닫으면 내림', async () => {
        const { events } = renderWithProviders(<HomeComposer username="alice" />, { user: USER })

        await events.click(screen.getByRole('button', { name: '방금 들은 곡 평가하기 바로 평가하기' }))

        expect(await screen.findByRole('dialog', { name: '곡·앨범 평가' })).toBeInTheDocument()
        expect(loadQuickReviewDialog).toHaveBeenCalledTimes(1)

        await events.click(screen.getByRole('button', { name: '닫기' }))
        expect(screen.queryByRole('dialog')).toBeNull()
    })
})
