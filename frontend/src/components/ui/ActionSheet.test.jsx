import { useState } from 'react'
import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setMediaMatches } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import ActionSheet from './ActionSheet'

const WIDE = '(min-width: 768px)'
const trigger = () => screen.getByRole('button', { name: '동작 더 보기' })
const panel = () => screen.queryByRole('dialog', { name: '곡 하나' })
const closed = () => waitFor(() => expect(panel()).toBeNull())

function Harness({ onListen, onCopy }) {
    const [anchor, setAnchor] = useState(null)
    return (
        <>
            <button type="button" aria-haspopup="dialog" onClick={(event) => setAnchor(event.currentTarget)}>동작 더 보기</button>
            <button type="button">다음 단추</button>
            {anchor && (
                <ActionSheet
                    anchor={anchor}
                    title="곡 하나"
                    sub="가수"
                    items={[
                        { key: 'dig', label: '디깅', to: '/dig' },
                        { key: 'listen', label: '들은 날 기록', onClick: onListen },
                        { key: 'copy', label: '링크 복사', onClick: onCopy, keepOpen: true },
                    ]}
                    footer={<a href="https://example.test">바깥 링크</a>}
                    onClose={() => setAnchor(null)}
                />
            )}
        </>
    )
}

const renderMenu = () => {
    const onListen = vi.fn()
    const onCopy = vi.fn()
    return { ...renderWithProviders(<Harness onListen={onListen} onCopy={onCopy} />), onListen, onCopy }
}

describe('ActionSheet 넓은 화면', () => {
    beforeEach(() => setMediaMatches(WIDE, true))

    it('단추에 열림을 표시하고 첫 항목으로 초점을 옮기며, Esc로 닫으면 단추로 돌아옴', async () => {
        const { events } = renderMenu()
        await events.click(trigger())

        expect(panel()).not.toBeInstanceOf(HTMLDialogElement)
        expect(trigger()).toHaveAttribute('aria-expanded', 'true')
        expect(trigger()).toHaveAttribute('aria-controls', panel().id)
        expect(screen.getByRole('link', { name: '디깅' })).toHaveFocus()
        await events.keyboard('{ArrowDown}')
        expect(screen.getByRole('button', { name: '들은 날 기록' })).toHaveFocus()

        await events.keyboard('{Escape}')
        expect(trigger()).toHaveAttribute('aria-expanded', 'false')
        expect(trigger()).toHaveFocus()
        await closed()
    })

    it('마지막 항목에서 Tab을 누르면 닫히고 단추 다음 요소로 이어짐', async () => {
        const { events } = renderMenu()
        await events.click(trigger())
        await events.keyboard('{ArrowUp}')
        expect(screen.getByRole('link', { name: '바깥 링크' })).toHaveFocus()

        await events.tab()
        expect(trigger()).toHaveAttribute('aria-expanded', 'false')
        expect(screen.getByRole('button', { name: '다음 단추' })).toHaveFocus()
    })

    it('단추를 다시 누르거나 바깥을 누르면 닫힘', async () => {
        const { events } = renderMenu()
        await events.click(trigger())
        await events.click(trigger())
        expect(trigger()).toHaveAttribute('aria-expanded', 'false')
        await closed()

        await events.click(trigger())
        expect(trigger()).toHaveAttribute('aria-expanded', 'true')
        await events.click(document.body)
        expect(trigger()).toHaveAttribute('aria-expanded', 'false')
    })

    it('항목을 고르면 초점을 단추로 되돌린 뒤 실행하고, keepOpen 항목은 열어 둠', async () => {
        const { events, onListen, onCopy } = renderMenu()
        onListen.mockImplementation(() => expect(trigger()).toHaveFocus())

        await events.click(trigger())
        await events.click(screen.getByRole('button', { name: '링크 복사' }))
        expect(onCopy).toHaveBeenCalledTimes(1)
        expect(trigger()).toHaveAttribute('aria-expanded', 'true')

        await events.click(screen.getByRole('button', { name: '들은 날 기록' }))
        expect(onListen).toHaveBeenCalledTimes(1)
        expect(panel()).toBeNull()
    })
})

describe('ActionSheet 좁은 화면', () => {
    it('anchor를 넘겨도 하단 시트로 열리고 누르면 닫힘', async () => {
        const { events, onCopy } = renderMenu()
        await events.click(trigger())

        expect(panel()).toBeInstanceOf(HTMLDialogElement)
        expect(within(panel()).getByText('가수')).toBeInTheDocument()
        await events.click(screen.getByRole('button', { name: '링크 복사' }))
        expect(onCopy).toHaveBeenCalledTimes(1)
        expect(panel()).toBeNull()
    })
})
