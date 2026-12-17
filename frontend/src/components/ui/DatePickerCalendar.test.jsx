import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import DatePickerCalendar from './DatePickerCalendar'

const open = () => render(
    <div popover="manual" style={{ display: 'block' }}>
        <DatePickerCalendar
            selected={new Date(2026, 11, 18)}
            onSelect={vi.fn()}
            disabled={[{ after: new Date(2026, 11, 18) }]}
            startMonth={new Date(1900, 0, 1)}
            endMonth={new Date(2026, 11, 18)}
        />
    </div>,
)

describe('DatePickerCalendar', () => {
    it('연도와 월은 공용 선택 상자로 고르고, 고른 달이 달력에 나타남', async () => {
        open()
        const user = userEvent.setup()

        await user.click(screen.getByRole('combobox', { name: '월 12월' }))
        await user.click(await screen.findByRole('option', { name: '9월' }))
        expect(screen.getByRole('grid', { name: /2026년 9월|9월 2026/ })).toBeInTheDocument()

        await user.click(screen.getByRole('combobox', { name: '연도 2026년' }))
        await user.click(await screen.findByRole('option', { name: '2024년' }))
        expect(screen.getByRole('combobox', { name: '연도 2024년' })).toBeInTheDocument()
        expect(screen.getByRole('combobox', { name: '월 9월' })).toBeInTheDocument()
    })

    it('연도 목록이 열린 채 월을 누르면 월 목록만 남고, 다시 누르면 닫힘', async () => {
        open()
        const user = userEvent.setup({ pointerEventsCheck: 0 })
        const month = screen.getByRole('combobox', { name: '월 12월' })

        await user.click(screen.getByRole('combobox', { name: '연도 2026년' }))
        expect(await screen.findByRole('option', { name: '2026년' })).toBeInTheDocument()

        // 열린 목록 밖은 낭독기에서 가려지므로 미리 찾아 둔 단추를 누름
        await user.click(month)
        expect(await screen.findByRole('option', { name: '9월' })).toBeInTheDocument()
        expect(document.querySelectorAll('[role="listbox"]')).toHaveLength(1)

        await user.click(month)
        expect(document.querySelector('[role="listbox"]')).toBeNull()
        expect(month).toHaveFocus()
    })

    it('연도는 최근부터 보이고, 목록은 달력과 같은 최상위 층 안에 붙음', async () => {
        const { container } = open()
        const user = userEvent.setup()

        await user.click(screen.getByRole('combobox', { name: '연도 2026년' }))
        const list = await screen.findByRole('listbox')
        expect(container.querySelector('[popover]')).toContainElement(list)
        expect(screen.getAllByRole('option')[0]).toHaveTextContent('2026년')
    })
})
