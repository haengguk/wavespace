import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlayerBufferingContext } from '../../context/playerState'
import PlayButton from './PlayButton'

const renderButtons = (buffering) => render(
    <PlayerBufferingContext.Provider value={buffering}>
        <PlayButton playing aria-label="첫 곡 일시정지" />
        <PlayButton loaded aria-label="다른 곡 미리듣기" />
    </PlayerBufferingContext.Provider>,
)

describe('PlayButton', () => {
    it('소리를 기다리는 동안 재생 중인 곡의 단추만 파형 대신 회전 원을 보임', () => {
        renderButtons(true)

        const current = screen.getByRole('button', { name: '첫 곡 일시정지' })
        expect(current.querySelector('svg')).toHaveClass('animate-spin', 'motion-reduce:!animate-none')
        expect(current.querySelector('.mb-eq')).toBeNull()
        expect(current).toHaveAttribute('data-playing', 'true')
        expect(screen.getByRole('button', { name: '다른 곡 미리듣기' }).querySelector('.animate-spin')).toBeNull()
    })

    it('solid는 멈춰 있을 때도 검정, 기본은 회색', () => {
        render(<><PlayButton solid aria-label="첨부 곡" /><PlayButton aria-label="다른 곡" /></>)

        expect(screen.getByRole('button', { name: '첨부 곡' })).toHaveClass('bg-mb-accent')
        expect(screen.getByRole('button', { name: '다른 곡' })).toHaveClass('bg-mb-surface-2')
    })

    it('소리가 나오면 파형', () => {
        renderButtons(false)

        const current = screen.getByRole('button', { name: '첫 곡 일시정지' })
        expect(current.querySelector('.mb-eq')).not.toBeNull()
        expect(current.querySelector('.animate-spin')).toBeNull()
    })

    it('회전 원이 도는 동안에만 aria-busy', () => {
        const { rerender } = render(<PlayButton loading aria-label="첫 곡 미리듣기" />)
        const button = screen.getByRole('button', { name: '첫 곡 미리듣기' })
        expect(button).toHaveAttribute('aria-busy', 'true')

        rerender(<PlayButton aria-label="첫 곡 미리듣기" />)
        expect(button).not.toHaveAttribute('aria-busy')
    })

})
