import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_AGREEMENTS } from './agreementItems'
import SignupAgreements from './SignupAgreements'

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

function Form({ onLeave }) {
    const [value, setValue] = useState(EMPTY_AGREEMENTS)
    return (
        <>
            <p>약관 밖 빈 곳</p>
            <SignupAgreements value={value} onChange={setValue} onLeave={onLeave} noteId="note" />
            <button type="button">다음 단추</button>
        </>
    )
}

const setup = () => {
    const onLeave = vi.fn()
    render(<Form onLeave={onLeave} />)
    return { onLeave, events: userEvent.setup() }
}

describe('SignupAgreements 초점 이탈', () => {
    afterEach(() => vi.restoreAllMocks())

    it('다른 약관의 글자를 누르고 있는 동안과 뗀 뒤 모두 떠난 것으로 보지 않음', async () => {
        const { onLeave, events } = setup()
        await events.click(screen.getByLabelText(/이용약관에 동의/))

        const label = screen.getByText(/개인정보 수집/)
        await events.pointer({ keys: '[MouseLeft>]', target: label })
        await settle()
        expect(onLeave).not.toHaveBeenCalled()

        await events.pointer({ keys: '[/MouseLeft]', target: label })
        await settle()
        expect(screen.getByLabelText(/개인정보 수집/)).toBeChecked()
        expect(onLeave).not.toHaveBeenCalled()
    })

    it('약관 묶음 안의 보기 링크로 옮겨 가도 떠난 것으로 보지 않음', async () => {
        const { onLeave, events } = setup()
        await events.click(screen.getByLabelText(/이용약관에 동의/))
        await events.tab()

        expect(screen.getAllByRole('link', { name: /^보기/ })[0]).toHaveFocus()
        expect(onLeave).not.toHaveBeenCalled()
    })

    it('빈 곳을 누르면 손을 뗀 뒤에, 키보드로 떠나면 바로 알림', async () => {
        const { onLeave, events } = setup()
        await events.click(screen.getByLabelText(/이용약관에 동의/))

        const outside = screen.getByText('약관 밖 빈 곳')
        await events.pointer({ keys: '[MouseLeft>]', target: outside })
        await settle()
        expect(onLeave).not.toHaveBeenCalled()
        await events.pointer({ keys: '[/MouseLeft]', target: outside })
        await settle()
        expect(onLeave).toHaveBeenCalledTimes(1)

        await events.click(screen.getByLabelText(/만 14세/))
        await events.tab()
        expect(screen.getByRole('button', { name: '다음 단추' })).toHaveFocus()
        expect(onLeave).toHaveBeenCalledTimes(2)
    })

    it('다른 창으로 옮겨 가 초점이 문서에 남아 있으면 떠난 것으로 보지 않음', () => {
        const { onLeave } = setup()
        const terms = screen.getByLabelText(/이용약관에 동의/)
        terms.focus()

        fireEvent.blur(terms)

        expect(terms).toHaveFocus()
        expect(onLeave).not.toHaveBeenCalled()
    })

    it('모두 동의한 채로 떠나면 알리지 않음', async () => {
        const { onLeave, events } = setup()
        await events.click(screen.getByLabelText('모두 동의'))
        await events.click(screen.getByRole('button', { name: '다음 단추' }))
        await settle()

        expect(onLeave).not.toHaveBeenCalled()
    })
})
