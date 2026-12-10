import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../../test/render'
import NotificationBell from './NotificationBell'

describe('NotificationBell', () => {
    // 배지 글자는 18px 원에 담는 12px 예외 크기(DESIGN Badge). 개수는 단추 이름으로 읽혀 배지는 보조 표시
    it('개수 배지는 보조기기에서 숨기고 단추 이름이 개수를 읽음', () => {
        renderWithProviders(<NotificationBell count={12} />)

        const bell = screen.getByRole('button', { name: '알림, 안 읽음 12개' })
        const badge = bell.querySelector('[aria-hidden="true"].rounded-full')
        expect(badge).toHaveTextContent('9+')
        expect(badge).toHaveClass('h-[18px]', 'text-xs')
    })
})
