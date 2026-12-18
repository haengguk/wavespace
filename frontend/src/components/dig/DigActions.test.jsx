import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { setSingleKeysEnabled } from '../../utils/shortcuts'
import DigActions from './DigActions'

const renderActions = () => render(
    <DigActions
        canUndo
        onSkip={vi.fn()}
        onRate={vi.fn()}
        onSave={vi.fn()}
        onUndo={vi.fn()}
    />,
)

describe('DigActions', () => {
    it('되돌리기는 초점 순서로는 판단 버튼 뒤, 모바일에서는 하단 메뉴에 가리지 않도록 같은 줄 맨 앞의 아이콘', () => {
        renderActions()

        const buttons = screen.getAllByRole('button')
        expect(buttons.map((btn) => btn.textContent.trim())).toEqual(['넘기기', '평가', '담기', '되돌리기'])
        expect(buttons[3]).toHaveClass('max-md:order-first', 'max-md:w-11')
        expect(buttons[3].querySelector('span')).toHaveClass('max-md:sr-only')
    })

    it('되돌리기는 모바일 44px, 데스크톱은 보이는 36px에 눌림 영역 44px이고 무효한 높이 클래스가 없음', () => {
        renderActions()

        const classes = screen.getByRole('button', { name: '되돌리기' }).className.split(/\s+/)
        expect(classes).toContain('h-11')
        expect(classes).not.toContain('h-10')
        expect(classes).toEqual(expect.arrayContaining(['md:h-9', 'md:relative', 'md:before:absolute', 'md:before:-inset-y-1']))
    })

    it('데스크톱 단축키 안내는 되돌리기 옆 두 칸이 아니라 카드 전폭의 별도 행에서 줄바꿈 가능', () => {
        const { container } = renderActions()

        const hints = container.querySelector('p[aria-hidden="true"]')
        expect(hints.className.split(/\s+/)).toEqual(expect.arrayContaining(['md:col-span-3', 'flex-wrap']))
        expect(hints.className).not.toContain('md:col-span-2')
        expect(hints).toHaveTextContent('←넘기기')
    })

    it('한 글자 단축키를 끄면 Z 안내만 빠지고 방향키 안내는 남음', () => {
        setSingleKeysEnabled(false)
        const { container } = renderActions()

        const hints = container.querySelector('p[aria-hidden="true"]')
        expect(hints).toHaveTextContent('→담기')
        expect(hints).not.toHaveTextContent('Z')
        expect(screen.getByRole('button', { name: '되돌리기' })).not.toHaveAttribute('aria-keyshortcuts')
        setSingleKeysEnabled(true)
    })
})
