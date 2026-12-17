import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Button from './Button'

describe('Button', () => {
    it('꺼진 주 단추는 흐린 검정이 아니라 연회색 채움과 흐린 글자', () => {
        render(<Button disabled>저장</Button>)

        const button = screen.getByRole('button', { name: '저장' })
        expect(button).toBeDisabled()
        expect(button).toHaveClass('disabled:bg-mb-surface-2', 'disabled:text-mb-text-3')
        expect(button).not.toHaveClass('disabled:opacity-50')
    })

    it('저장 중인 주 단추와 다른 종류의 꺼진 단추는 원래 색을 흐리게', () => {
        render(
            <>
                <Button loading>저장 중</Button>
                <Button variant="secondary" disabled>취소</Button>
            </>,
        )

        for (const name of ['저장 중', '취소']) {
            const button = screen.getByRole('button', { name })
            expect(button).toBeDisabled()
            expect(button).toHaveClass('disabled:opacity-50')
            expect(button).not.toHaveClass('disabled:bg-mb-surface-2')
        }
    })

    it('진행 표시를 직접 그리는 단추(busy)는 꺼져도 원래 색 그대로이고 회전 표시를 더하지 않음', () => {
        const { container } = render(<Button busy disabled>저장 중</Button>)

        const button = screen.getByRole('button', { name: '저장 중' })
        expect(button).toBeDisabled()
        expect(button.className).not.toMatch(/disabled:(bg|text|opacity)-/)
        expect(container.querySelector('.animate-spin')).toBeNull()
    })
})
