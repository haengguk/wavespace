import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import useAfterPress from './useAfterPress'

function Field({ onLeave }) {
    const afterPress = useAfterPress()
    return (
        <>
            <input aria-label="칸" onBlur={() => afterPress(onLeave)} />
            <button type="button">단추</button>
        </>
    )
}

const setup = () => {
    vi.useFakeTimers()
    const onLeave = vi.fn()
    const view = render(<Field onLeave={onLeave} />)
    return { ...view, onLeave, field: screen.getByLabelText('칸'), button: screen.getByRole('button', { name: '단추' }) }
}

describe('useAfterPress', () => {
    it('누르는 중이 아니면 바로 실행', () => {
        const { onLeave, field } = setup()

        fireEvent.blur(field)

        expect(onLeave).toHaveBeenCalledExactlyOnceWith(null)
    })

    // 글자·링크를 끌거나 메뉴를 열면 mouseup이 오지 않는 브라우저가 있음
    it.each([['mouseUp'], ['dragEnd'], ['contextMenu']])('누르는 중이면 %s 뒤에 누른 요소와 함께 한 번 실행', (end) => {
        const { onLeave, field, button } = setup()

        fireEvent.mouseDown(button)
        fireEvent.blur(field)
        vi.runAllTimers()
        expect(onLeave).not.toHaveBeenCalled()

        fireEvent[end](button)
        fireEvent.click(button)
        expect(onLeave).not.toHaveBeenCalled()
        vi.runAllTimers()
        expect(onLeave).toHaveBeenCalledExactlyOnceWith(button)
    })

    it('화면을 떠나면 미룬 처리를 버림', () => {
        const { onLeave, field, button, unmount } = setup()

        fireEvent.mouseDown(button)
        fireEvent.blur(field)
        fireEvent.mouseUp(button)
        unmount()
        vi.runAllTimers()

        expect(onLeave).not.toHaveBeenCalled()
    })
})
