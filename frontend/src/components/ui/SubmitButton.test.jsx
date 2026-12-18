import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import SubmitButton from './SubmitButton'

const DIMMED = ['disabled:bg-mb-surface-2', 'disabled:text-mb-text-3', 'disabled:opacity-50']

describe('SubmitButton', () => {
    it.each([['loading', '저장 중'], ['done', '저장됨']])('%s에는 눌리지 않지만 검정을 유지하고 진행 표시는 하나만', (status, text) => {
        const { container } = render(<SubmitButton status={status} label="저장" loadingLabel="저장 중" doneLabel="저장됨" />)

        const button = screen.getByRole('button', { name: text })
        expect(button).toBeDisabled()
        expect(button).toHaveClass('bg-mb-accent', 'text-mb-accent-ink')
        DIMMED.forEach((name) => expect(button).not.toHaveClass(name))
        expect(container.querySelectorAll('.animate-spin')).toHaveLength(status === 'loading' ? 1 : 0)
    })

    it('보낼 수 없어 꺼 둔 단추는 다른 주 단추처럼 회색', () => {
        render(<SubmitButton label="저장" disabled />)

        expect(screen.getByRole('button', { name: '저장' })).toHaveClass('disabled:bg-mb-surface-2', 'disabled:text-mb-text-3')
    })
})
