import { fireEvent, render, screen } from '@testing-library/react'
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

        const group = screen.getByRole('radiogroup', { name: '별점' })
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

    it.each([
        ['touch', [3.5]],
        ['pen', [3.5]],
        ['mouse', []],
    ])('%s로 좌우로 밀었다 떼면 %j를 알림', (pointerType, picked) => {
        const onChange = vi.fn()
        render(<Controlled onChange={onChange} />)
        const group = screen.getByRole('radiogroup', { name: '별점' })
        vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 240 })

        fireEvent.pointerDown(group, { pointerType, pointerId: 1, clientX: 20, clientY: 10 })
        fireEvent.pointerMove(group, { pointerType, pointerId: 1, clientX: 160, clientY: 10 })
        fireEvent.pointerUp(group, { pointerType, pointerId: 1, clientX: 160, clientY: 10 })

        expect(onChange.mock.calls.map(([rating]) => rating)).toEqual(picked)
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

describe('RatingInput 좁은 카드(compact)', () => {
    const setup = (props = {}) => {
        const onChange = vi.fn()
        render(<Controlled compact onChange={onChange} {...props} />)
        const group = screen.getByRole('radiogroup', { name: '별점' })
        vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 160 })
        const labelOf = (name) => screen.getByRole('radio', { name }).closest('label')
        const press = (name, pointerType, clientX) => {
            const label = labelOf(name)
            fireEvent.pointerDown(label, { pointerType, pointerId: 1, clientX, clientY: 10 })
            return { label, release: () => { fireEvent.pointerUp(label, { pointerType, pointerId: 1, clientX, clientY: 10 }); fireEvent.click(label) } }
        }
        const picked = () => onChange.mock.calls.map(([rating]) => rating)
        return { user: userEvent.setup(), group, labelOf, press, picked }
    }

    it.each(['touch', 'pen'])('%s로 별의 왼쪽 반쪽을 톡 눌러도 별 하나로 저장하고, 누르는 동안 말풍선도 같은 점수', (pointerType) => {
        const { press, picked } = setup()
        const { release } = press('3.5점', pointerType, 100)

        expect(screen.getByText('4점')).toBeInTheDocument()
        release()

        expect(picked()).toEqual([4])
        expect(screen.getByRole('radio', { name: '4점' })).toBeChecked()
    })

    it('3.5점일 때 이미 고른 반쪽을 톡 눌러도 4점으로 올라가고, 같은 별을 다시 누르면 저장하지 않음', () => {
        const { press, picked } = setup({ initial: 3.5 })

        press('3.5점', 'touch', 100).release()
        press('3.5점', 'touch', 100).release()

        expect(picked()).toEqual([4])
    })

    it('손가락으로 밀면 반 별로 고르고, 뒤따르는 click이 별 하나로 바꾸지 않음', () => {
        const { group, labelOf, picked } = setup()

        fireEvent.pointerDown(labelOf('1점'), { pointerType: 'touch', pointerId: 1, clientX: 20, clientY: 10 })
        fireEvent.pointerMove(group, { pointerType: 'touch', pointerId: 1, clientX: 110, clientY: 10 })
        expect(screen.getByText('3.5점')).toBeInTheDocument()
        fireEvent.pointerUp(group, { pointerType: 'touch', pointerId: 1, clientX: 110, clientY: 10 })
        fireEvent.click(labelOf('3.5점'))

        expect(picked()).toEqual([3.5])
    })

    it('마우스와 낭독기는 반쪽을 그대로 고름', async () => {
        const { user, labelOf, picked } = setup()

        await user.click(labelOf('3.5점'))
        fireEvent.click(screen.getByRole('radio', { name: '2.5점' }))

        expect(picked()).toEqual([3.5, 2.5])
    })

    it('저장 중(busy)에는 톡 눌러도 무시', () => {
        const { press, picked } = setup({ busy: true })
        press('3.5점', 'touch', 100).release()
        expect(picked()).toEqual([])
    })
})

describe('RatingInput 키보드 확정(confirmKeys)', () => {
    const setup = (props = {}) => {
        const onChange = vi.fn()
        const onDraftChange = vi.fn()
        render(
            <>
                <Controlled initial={3} confirmKeys onChange={onChange} onDraftChange={onDraftChange} {...props} />
                <button type="button">다음</button>
            </>,
        )
        screen.getByRole('radio', { name: '3점' }).focus()
        return { user: userEvent.setup(), onChange, onDraftChange }
    }

    it('방향키는 선택과 초점만 옮기고 Enter에서 한 번만 알림', async () => {
        const { user, onChange, onDraftChange } = setup()

        await user.keyboard('{ArrowRight}{ArrowRight}{ArrowUp}')
        expect(onChange).not.toHaveBeenCalled()
        expect(onDraftChange).toHaveBeenLastCalledWith(3.5)
        expect(screen.getByRole('radio', { name: '3.5점' })).toBeChecked()
        expect(screen.getByRole('radio', { name: '3.5점' })).toHaveFocus()

        await user.keyboard('{Enter}')
        expect(onChange.mock.calls).toEqual([[3.5]])
        expect(onDraftChange).toHaveBeenLastCalledWith(null)
        expect(screen.getByRole('radio', { name: '3.5점' })).toHaveFocus()
    })

    it('Space도 확정이고, 처음 값으로 돌아와 확정하면 알리지 않음', async () => {
        const { user, onChange } = setup()

        await user.keyboard('{ArrowRight}{ArrowLeft}[Space]')
        expect(onChange).not.toHaveBeenCalled()
        await user.keyboard('{ArrowLeft}[Space]')
        expect(onChange.mock.calls).toEqual([[2.5]])
    })

    it('초점이 나갈 때 한 번 알리고, commitOnBlur가 꺼져 있으면 취소', async () => {
        const { user, onChange } = setup()
        await user.keyboard('{ArrowRight}{ArrowRight}')
        await user.tab()
        expect(screen.getByRole('button', { name: '다음' })).toHaveFocus()
        expect(onChange.mock.calls).toEqual([[4]])
    })

    it('commitOnBlur가 꺼져 있으면 초점이 나갈 때 미리보기만 지움', async () => {
        const { user, onChange } = setup({ commitOnBlur: false })
        await user.keyboard('{ArrowRight}')
        await user.tab()
        expect(onChange).not.toHaveBeenCalled()
        expect(screen.getByRole('radio', { name: '3점' })).toBeChecked()
    })

    it('Esc는 원래 점수로 되돌리고 초점도 그 점수로', async () => {
        const { user, onChange } = setup()
        await user.keyboard('{ArrowRight}{ArrowRight}{Escape}')
        expect(screen.getByRole('radio', { name: '3점' })).toBeChecked()
        expect(screen.getByRole('radio', { name: '3점' })).toHaveFocus()
        await user.tab()
        expect(onChange).not.toHaveBeenCalled()
    })

    it('마우스로 누르면 미리보기를 버리고 누른 점수만 바로 알림', async () => {
        const { user, onChange } = setup()
        await user.keyboard('{ArrowRight}')
        await user.click(screen.getByRole('radio', { name: '5점' }))
        expect(onChange.mock.calls).toEqual([[5]])
    })

    it('저장 중(busy)에는 입력을 무시하고 초점은 그대로', async () => {
        const { user, onChange, onDraftChange } = setup({ busy: true })
        const focused = screen.getByRole('radio', { name: '3점' })

        expect(focused).toBeEnabled()
        expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-busy', 'true')
        await user.keyboard('{ArrowRight}{Enter}')
        expect(focused).toHaveFocus()
        await user.click(screen.getByRole('radio', { name: '5점' }))
        expect(onChange).not.toHaveBeenCalled()
        expect(onDraftChange).not.toHaveBeenCalled()
        expect(focused).toBeChecked()
    })
})
