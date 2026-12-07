import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Pagination from './Pagination'

describe('Pagination', () => {
    it('첫 쪽에서는 이전 단추가 없고 지금 쪽에 aria-current', () => {
        render(<Pagination page={1} totalPages={5} onChange={() => {}} label="목록 페이지" />)

        const nav = screen.getByRole('navigation', { name: '목록 페이지' })
        expect(nav).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: '이전 페이지' })).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: '1페이지' })).toHaveAttribute('aria-current', 'page')
        expect(screen.getByRole('button', { name: '2페이지' })).not.toHaveAttribute('aria-current')
    })

    it('끝 쪽에서는 다음 단추가 없고, 누른 쪽 번호를 알림', async () => {
        const onChange = vi.fn()
        render(<Pagination page={5} totalPages={5} onChange={onChange} />)
        const user = userEvent.setup()

        expect(screen.queryByRole('button', { name: '다음 페이지' })).not.toBeInTheDocument()
        await user.click(screen.getByRole('button', { name: '이전 페이지' }))
        expect(onChange).toHaveBeenLastCalledWith(4)
        await user.click(screen.getByRole('button', { name: '1페이지' }))
        expect(onChange).toHaveBeenLastCalledWith(1)
    })

    it('한 쪽뿐이면 그리지 않음', () => {
        const { container } = render(<Pagination page={1} totalPages={1} onChange={() => {}} />)
        expect(container).toBeEmptyDOMElement()
    })
})
