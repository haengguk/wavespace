import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Heart } from 'lucide-react'
import RoundButton from './RoundButton'

const tipOf = (button) => button.parentElement.querySelector('.mb-tooltip')

afterEach(() => {
    vi.useRealTimers()
})

describe('RoundButton', () => {
    it('label이 단추 이름이 되고, 같은 문구의 툴팁은 낭독기에서 숨김', () => {
        render(<RoundButton label="좋아요 12" pressed={false}><Heart /></RoundButton>)
        const button = screen.getByRole('button', { name: '좋아요 12' })
        expect(button).toHaveAttribute('aria-pressed', 'false')
        expect(tipOf(button)).toHaveTextContent('좋아요 12')
        expect(tipOf(button)).toHaveAttribute('aria-hidden', 'true')
        expect(tipOf(button)).not.toHaveAttribute('data-open')
    })

    it('포인터는 400ms 뒤에 툴팁을 띄우고, 벗어나면 닫음', () => {
        vi.useFakeTimers()
        render(<RoundButton label="나중에 듣기"><Heart /></RoundButton>)
        const button = screen.getByRole('button', { name: '나중에 듣기' })
        const wrapper = button.parentElement

        fireEvent.pointerEnter(wrapper, { pointerType: 'mouse' })
        act(() => { vi.advanceTimersByTime(399) })
        expect(tipOf(button)).not.toHaveAttribute('data-open')
        act(() => { vi.advanceTimersByTime(1) })
        expect(tipOf(button)).toHaveAttribute('data-open')

        fireEvent.pointerLeave(wrapper)
        expect(tipOf(button)).not.toHaveAttribute('data-open')
    })

    it('터치는 툴팁을 띄우지 않음', () => {
        vi.useFakeTimers()
        render(<RoundButton label="더 보기"><Heart /></RoundButton>)
        const button = screen.getByRole('button', { name: '더 보기' })
        fireEvent.pointerEnter(button.parentElement, { pointerType: 'touch' })
        act(() => { vi.advanceTimersByTime(1000) })
        expect(tipOf(button)).not.toHaveAttribute('data-open')
    })

    it('Esc로 열린 툴팁을 닫음', () => {
        vi.useFakeTimers()
        render(<RoundButton label="리스트에 담기"><Heart /></RoundButton>)
        const button = screen.getByRole('button', { name: '리스트에 담기' })
        fireEvent.pointerEnter(button.parentElement, { pointerType: 'mouse' })
        act(() => { vi.advanceTimersByTime(400) })
        expect(tipOf(button)).toHaveAttribute('data-open')

        fireEvent.keyDown(document, { key: 'Escape' })
        expect(tipOf(button)).not.toHaveAttribute('data-open')
    })

    it.each([
        ['aria-expanded', { 'aria-expanded': true }],
        ['menuOpen', { menuOpen: true }],
    ])('단추가 연 메뉴가 떠 있는 동안(%s)에는 다시 올려도 툴팁을 띄우지 않고, 닫히면 다시 띄움', (_, open) => {
        vi.useFakeTimers()
        const { rerender } = render(<RoundButton label="더 보기" {...open}><Heart /></RoundButton>)
        const button = screen.getByRole('button', { name: '더 보기' })
        fireEvent.pointerEnter(button.parentElement, { pointerType: 'mouse' })
        act(() => { vi.advanceTimersByTime(400) })
        expect(tipOf(button)).not.toHaveAttribute('data-open')

        rerender(<RoundButton label="더 보기" aria-expanded={false}><Heart /></RoundButton>)
        expect(tipOf(button)).toHaveAttribute('data-open')
    })

    it('caption은 768px 미만에서만 단추 안 아이콘 아래에 보이고, 단추 이름은 label 그대로', async () => {
        const onClick = vi.fn()
        render(<RoundButton label="나중에 듣기 해제" caption="나중에" tone="cover" active onClick={onClick}><Heart /></RoundButton>)
        const button = screen.getByRole('button', { name: '나중에 듣기 해제' })
        const caption = screen.getByText('나중에')

        expect(button).toContainElement(caption)
        expect(button.getAttribute('aria-label')).toContain(caption.textContent)
        expect(caption).toHaveAttribute('aria-hidden', 'true')
        expect(caption).toHaveClass('md:hidden', 'text-sm', 'text-mb-on-cover')
        fireEvent.click(caption)
        expect(onClick).toHaveBeenCalledTimes(1)
    })

    it('caption이 없으면 아이콘만 둠', () => {
        render(<RoundButton label="링크 복사" tone="cover"><Heart /></RoundButton>)
        expect(screen.getByRole('button', { name: '링크 복사' })).toHaveTextContent('')
    })

    it('색 머리 안에서는 머리 버튼 색으로 툴팁을 그림', () => {
        render(<RoundButton label="좋아요" tone="cover"><Heart /></RoundButton>)
        const tip = tipOf(screen.getByRole('button', { name: '좋아요' }))
        expect(tip.style.getPropertyValue('--mb-tip-bg')).toBe('var(--mb-head-btn)')
    })
})
