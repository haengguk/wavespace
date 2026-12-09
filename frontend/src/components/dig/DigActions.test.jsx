import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import DigActions from './DigActions'

describe('DigActions', () => {
    it('모바일에서도 3개 판단 버튼 뒤 자연 DOM 순서로 되돌리기 버튼을 배치', () => {
        render(
            <DigActions
                canUndo
                onSkip={vi.fn()}
                onRate={vi.fn()}
                onSave={vi.fn()}
                onUndo={vi.fn()}
            />,
        )

        const buttons = screen.getAllByRole('button')
        expect(buttons.map((btn) => btn.textContent.trim())).toEqual(['넘기기', '평가', '담기', '되돌리기'])
        expect(buttons[3].className).not.toContain('order-first')
    })
})
