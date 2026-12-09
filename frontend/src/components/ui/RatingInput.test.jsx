import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import RatingInput from './RatingInput'

function Controlled({ initial = 0, onChange = () => {}, ...props }) {
    const [value, setValue] = useState(initial)
    return (
        <RatingInput
            value={value}
            onChange={(next) => {
                setValue(next)
                onChange(next)
            }}
            {...props}
        />
    )
}

describe('RatingInput', () => {
    it('반 별 단위 라디오 열 개 중 고른 값을 알리고 그 칸이 선택됨', async () => {
        const onChange = vi.fn()
        render(<Controlled onChange={onChange} />)
        const user = userEvent.setup()

        const group = screen.getByRole('radiogroup', { name: '평점' })
        expect(group.querySelectorAll('input[type="radio"]')).toHaveLength(10)

        await user.click(screen.getByRole('radio', { name: '3.5점' }))

        expect(onChange).toHaveBeenLastCalledWith(3.5)
        expect(screen.getByRole('radio', { name: '3.5점' })).toBeChecked()
    })

    it('방향키는 반 별씩 옮김', async () => {
        const onChange = vi.fn()
        render(<Controlled initial={3} onChange={onChange} />)
        const user = userEvent.setup()

        screen.getByRole('radio', { name: '3점' }).focus()
        await user.keyboard('{ArrowRight}')
        expect(onChange).toHaveBeenLastCalledWith(3.5)
        await user.keyboard('{ArrowLeft}{ArrowLeft}')
        expect(onChange).toHaveBeenLastCalledWith(2.5)
    })

    it('정수 입력은 별 하나가 라디오 하나', () => {
        render(<Controlled half={false} />)
        expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'))).toEqual(['1점', '2점', '3점', '4점', '5점'])
    })

    it('처리 중이면 눌러도 값을 바꾸지 않고 라디오 입력도 비활성화됨', async () => {
        const onChange = vi.fn()
        render(<Controlled disabled onChange={onChange} />)
        const user = userEvent.setup()

        const radio = screen.getByRole('radio', { name: '4점' })
        expect(radio).toBeDisabled()
        await user.click(radio)

        expect(onChange).not.toHaveBeenCalled()
        expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-busy', 'true')
    })
})
