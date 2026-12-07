import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setReducedMotion } from '../../test/browserMocks'
import ExpandableComment from './ExpandableComment'

// jsdom은 줄바꿈을 계산하지 않아 높이 두 값을 직접 정해 넘침 여부를 흉내
function mockHeights(scrollHeight, clientHeight) {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(scrollHeight)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight)
}

describe('ExpandableComment', () => {
    beforeEach(() => {
        setReducedMotion(true)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('여섯 줄 안에 들어가는 글에는 더 보기가 없음', () => {
        mockHeights(120, 120)
        render(<ExpandableComment text="짧은 리뷰" />)

        expect(screen.getByText('짧은 리뷰')).toBeInTheDocument()
        expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })

    it('넘치는 글은 더 보기로 펼치고 접기로 다시 줄임', async () => {
        mockHeights(400, 160)
        render(<ExpandableComment text="아주 긴 리뷰" />)
        const user = userEvent.setup()

        const more = screen.getByRole('button', { name: '더 보기' })
        expect(more).toHaveAttribute('aria-expanded', 'false')
        expect(screen.getByText('아주 긴 리뷰')).toHaveClass('line-clamp-6')

        await user.click(more)
        expect(screen.getByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true')
        expect(screen.getByText('아주 긴 리뷰')).not.toHaveClass('line-clamp-6')

        await user.click(screen.getByRole('button', { name: '접기' }))
        expect(screen.getByRole('button', { name: '더 보기' })).toBeInTheDocument()
        expect(screen.getByText('아주 긴 리뷰')).toHaveClass('line-clamp-6')
    })
})
