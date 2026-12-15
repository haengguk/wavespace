import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import Select from './Select'

const OPTIONS = [
    { value: '', label: '전체' },
    { value: 'SEOUL', label: '서울' },
    { value: 'BUSAN', label: '부산' },
]

function Controlled({ initial = '', onChange = () => {} }) {
    const [value, setValue] = useState(initial)
    return (
        <Select
            label="지역"
            value={value}
            options={OPTIONS}
            onChange={(next) => {
                setValue(next)
                onChange(next)
            }}
        />
    )
}

describe('Select', () => {
    it('열어서 항목을 고르면 값을 알리고 단추 이름이 바뀜', async () => {
        const onChange = vi.fn()
        render(<Controlled onChange={onChange} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('combobox', { name: '지역 전체' }))
        await user.click(await screen.findByRole('option', { name: '서울' }))

        expect(onChange).toHaveBeenLastCalledWith('SEOUL')
        expect(screen.getByRole('combobox', { name: '지역 서울' })).toBeInTheDocument()
    })

    it("'전체'는 내부 값 대신 빈 문자열로 알림", async () => {
        const onChange = vi.fn()
        render(<Controlled initial="BUSAN" onChange={onChange} />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('combobox', { name: '지역 부산' }))
        await user.click(await screen.findByRole('option', { name: '전체' }))

        expect(onChange).toHaveBeenLastCalledWith('')
    })

    it('키보드로 고르고 닫히면 포커스가 단추로 돌아옴', async () => {
        const onChange = vi.fn()
        render(<Controlled onChange={onChange} />)
        const user = userEvent.setup()

        const trigger = screen.getByRole('combobox', { name: '지역 전체' })
        trigger.focus()
        await user.keyboard('{Enter}')
        await screen.findByRole('listbox')
        await user.keyboard('{ArrowDown}{Enter}')

        expect(onChange).toHaveBeenLastCalledWith('SEOUL')
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
        expect(screen.getByRole('combobox', { name: '지역 서울' })).toHaveFocus()
    })

    it('눌러서 열면 항목의 초점 테두리를 감추고, 키보드로 옮기면 다시 보임', async () => {
        render(<Controlled />)
        const user = userEvent.setup()

        await user.click(screen.getByRole('combobox', { name: '지역 전체' }))
        const list = await screen.findByRole('listbox')
        expect(list).toHaveAttribute('data-pointer-focus')
        await user.keyboard('{ArrowDown}')
        expect(list).not.toHaveAttribute('data-pointer-focus')
        await user.keyboard('{Escape}')

        screen.getByRole('combobox', { name: '지역 전체' }).focus()
        await user.keyboard('{Enter}')
        expect(await screen.findByRole('listbox')).not.toHaveAttribute('data-pointer-focus')
    })
})
