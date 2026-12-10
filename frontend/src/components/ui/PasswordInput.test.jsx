import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PasswordInput from './PasswordInput'

function Field(props) {
    return (
        <>
            <label htmlFor="pw">비밀번호</label>
            <PasswordInput id="pw" autoComplete="new-password" aria-describedby="pw-note" aria-invalid {...props} />
            <p id="pw-note">8자 이상</p>
        </>
    )
}

describe('PasswordInput', () => {
    it('입력칸 속성을 그대로 넘기고 모바일 16px 글자 클래스를 유지', () => {
        render(<Field className="mt-2" />)
        const input = screen.getByLabelText('비밀번호')

        expect(input).toHaveAttribute('type', 'password')
        expect(input).toHaveAttribute('autocomplete', 'new-password')
        expect(input).toHaveAttribute('aria-invalid', 'true')
        expect(input).toHaveAccessibleDescription('8자 이상')
        expect(input).toHaveClass('h-11', 'text-base', 'md:text-body', 'pr-11')
        expect(input.parentElement).toHaveClass('relative', 'mt-2')
    })

    it('보기 단추는 이름을 유지한 채 눌림 상태로 표시 여부를 알리고 입력 초점을 빼앗지 않음', async () => {
        const user = userEvent.setup()
        const onBlur = vi.fn()
        render(<Field onBlur={onBlur} />)
        const input = screen.getByLabelText('비밀번호')
        const toggle = screen.getByRole('button', { name: '비밀번호 보기' })
        expect(toggle).toHaveAttribute('type', 'button')
        expect(toggle).toHaveAttribute('aria-pressed', 'false')

        await user.type(input, 'secret')
        await user.click(toggle)

        expect(input).toHaveAttribute('type', 'text')
        expect(input).toHaveValue('secret')
        expect(toggle).toHaveAttribute('aria-pressed', 'true')
        expect(screen.getByRole('button', { name: '비밀번호 보기' })).toBe(toggle)
        expect(input).toHaveFocus()
        expect(onBlur).not.toHaveBeenCalled()

        await user.click(toggle)
        expect(input).toHaveAttribute('type', 'password')
        expect(toggle).toHaveAttribute('aria-pressed', 'false')
    })

    it('한 화면의 여러 칸은 단추 이름으로 구별', () => {
        render(<Field revealLabel="새 비밀번호 확인 보기" />)

        expect(screen.getByRole('button', { name: '새 비밀번호 확인 보기' })).toBeInTheDocument()
    })

    it('잠긴 칸의 보기 단추도 잠가 Tab 순서에서 뺌', () => {
        render(<Field disabled />)

        expect(screen.getByLabelText('비밀번호')).toBeDisabled()
        expect(screen.getByRole('button', { name: '비밀번호 보기' })).toBeDisabled()
    })
})
