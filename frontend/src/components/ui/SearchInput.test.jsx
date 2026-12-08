import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SearchInput from './SearchInput'

describe('SearchInput', () => {
    it('지우기 단추를 누르면 값을 비우고 입력칸으로 초점을 되돌림', async () => {
        const onChange = vi.fn()
        const user = userEvent.setup()
        render(<SearchInput value="라디오헤드" onChange={onChange} label="음악 검색" />)

        const input = screen.getByRole('searchbox', { name: '음악 검색' })
        expect(input).toHaveValue('라디오헤드')

        await user.click(screen.getByRole('button', { name: '입력 지우기' }))

        expect(input).toHaveValue('')
        expect(onChange).toHaveBeenCalledWith('')
        expect(input).toHaveFocus()
    })

    it('Enter 제출 시 공백을 정리한 값을 즉시 전달', async () => {
        const onChange = vi.fn()
        const user = userEvent.setup()
        render(<SearchInput value="" onChange={onChange} label="음악 검색" />)

        const input = screen.getByRole('searchbox', { name: '음악 검색' })
        await user.type(input, '  ok computer  {enter}')

        expect(onChange).toHaveBeenCalledWith('ok computer')
    })
})
