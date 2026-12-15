import { act, fireEvent, render, screen } from '@testing-library/react'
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

    describe('한글 입력', () => {
        const setup = () => {
            vi.useFakeTimers()
            const onChange = vi.fn()
            render(<SearchInput value="" onChange={onChange} label="음악 검색" />)
            return { onChange, input: screen.getByRole('searchbox', { name: '음악 검색' }) }
        }
        const typeComposing = (input, value) => fireEvent.input(input, { target: { value }, isComposing: true })
        const wait = () => act(() => { vi.advanceTimersByTime(400) })

        it('끝 글자가 자음·모음뿐인 미완성 글자는 디바운스로 보내지 않음', () => {
            const { onChange, input } = setup()

            typeComposing(input, '뉴ㅈ')
            wait()
            expect(onChange).not.toHaveBeenCalled()

            typeComposing(input, '뉴진')
            wait()
            expect(onChange).toHaveBeenLastCalledWith('뉴진')
        })

        it('조합 중이라도 완성 음절로 끝나면 보내 마지막 음절이 조합 상태로 남아도 검색됨', () => {
            const { onChange, input } = setup()

            typeComposing(input, '아이유')
            wait()
            expect(onChange).toHaveBeenCalledWith('아이유')
        })

        it('한글이 아닌 조합(변환 전)은 보류했다가 조합이 끝나면 보냄', () => {
            const { onChange, input } = setup()

            typeComposing(input, 'かれ')
            wait()
            expect(onChange).not.toHaveBeenCalled()

            fireEvent.input(input, { target: { value: '彼' }, isComposing: true })
            fireEvent.compositionEnd(input)
            wait()
            expect(onChange).toHaveBeenCalledWith('彼')
        })

        it('미완성 글자라도 Enter로 제출하면 그대로 보냄', () => {
            const { onChange, input } = setup()

            typeComposing(input, 'ㅋㅋ')
            fireEvent.submit(input.closest('form'))
            expect(onChange).toHaveBeenCalledWith('ㅋㅋ')
        })
    })
})
