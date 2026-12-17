import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cwd } from 'node:process'
import { useRef, useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import DialogShell from './DialogShell'

// 테스트 설정(css: false)이 CSS 가져오기를 비우므로 원문을 직접 읽음
const INDEX_CSS = readFileSync(resolve(cwd(), 'src/index.css'), 'utf8')

const MARK = 'data-pointer-focus'

// 단추를 누르거나 검색칸에서 Enter를 치면 열리는 창
function Opener({ dialogProps }) {
    const [open, setOpen] = useState(false)
    const titleRef = useRef(null)
    return (
        <>
            <form onSubmit={(event) => { event.preventDefault(); setOpen(true) }}>
                <input type="search" aria-label="찾기" />
            </form>
            <button type="button" onClick={() => setOpen(true)}>열기</button>
            {open && (
                <DialogShell aria-label="창" initialFocusRef={titleRef} onClose={() => setOpen(false)} {...dialogProps}>
                    <input ref={titleRef} type="text" aria-label="제목" />
                    <button type="button">확인</button>
                </DialogShell>
            )}
        </>
    )
}

const renderOpener = (dialogProps) => {
    render(<Opener dialogProps={dialogProps} />)
    return userEvent.setup()
}

const tap = (user, target) => user.pointer([{ keys: '[TouchA]', target }])

describe('DialogShell 초점 테두리', () => {
    it.each([
        ['마우스로 누르면', (user, button) => user.click(button)],
        ['터치하면', tap],
    ])('%s 첫 초점이 옮겨지기 전부터 테두리를 감춤', async (_name, press) => {
        const marked = []
        const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function open() {
            marked.push(this.hasAttribute(MARK))
            this.setAttribute('open', '')
        })
        const user = renderOpener()

        await press(user, screen.getByRole('button', { name: '열기' }))

        expect(showModal).toHaveBeenCalled()
        expect(marked[0]).toBe(true)
        expect(screen.getByRole('dialog')).toHaveAttribute(MARK)
    })

    it('키보드로 열면 감추지 않음', async () => {
        const user = renderOpener()

        screen.getByRole('button', { name: '열기' }).focus()
        await user.keyboard('{Enter}')

        expect(screen.getByRole('dialog')).not.toHaveAttribute(MARK)
    })

    it('눌러서 연 창에서 키보드로 옮기면 바로 그리고, 다시 누르면 감춤', async () => {
        const user = renderOpener()
        await user.click(screen.getByRole('button', { name: '열기' }))
        const dialog = screen.getByRole('dialog')

        await user.keyboard('{Shift}')
        expect(dialog).toHaveAttribute(MARK)
        await user.tab()
        expect(dialog).not.toHaveAttribute(MARK)

        await user.click(screen.getByRole('button', { name: '확인' }))
        expect(dialog).toHaveAttribute(MARK)
        await user.keyboard('{ArrowDown}')
        expect(dialog).not.toHaveAttribute(MARK)
    })

    it('입력칸에 글을 쓰는 동안에는 띄어쓰기와 커서 이동에도 감춘 채 유지', async () => {
        const user = renderOpener()
        await user.click(screen.getByRole('button', { name: '열기' }))

        await user.type(screen.getByRole('textbox', { name: '제목' }), '새벽에 듣는 노래{ArrowLeft}{Home}')

        expect(screen.getByRole('dialog')).toHaveAttribute(MARK)
    })

    it('터치한 검색칸에서 화면 키보드의 완료(Enter)로 연 창은 감춤', async () => {
        const user = renderOpener()
        const search = screen.getByRole('searchbox', { name: '찾기' })

        await tap(user, search)
        search.focus()
        await user.keyboard('coldplay{Enter}')
        expect(screen.getByRole('dialog')).toHaveAttribute(MARK)
    })

    it('마우스로 누른 검색칸이라도 키보드 Enter로 연 창은 그림', async () => {
        const user = renderOpener()

        await user.click(screen.getByRole('searchbox', { name: '찾기' }))
        await user.keyboard('coldplay{Enter}')

        expect(screen.getByRole('dialog')).not.toHaveAttribute(MARK)
    })

    it('쓰는 쪽이 넘긴 처리기와 함께 실행', async () => {
        const onKeyDown = vi.fn()
        const onPointerDown = vi.fn()
        const user = renderOpener({ onKeyDown, onPointerDown })
        await user.click(screen.getByRole('button', { name: '열기' }))
        const dialog = screen.getByRole('dialog')

        await user.tab()
        expect(onKeyDown).toHaveBeenCalled()
        expect(dialog).not.toHaveAttribute(MARK)

        await user.click(screen.getByRole('button', { name: '확인' }))
        expect(onPointerDown).toHaveBeenCalled()
        expect(dialog).toHaveAttribute(MARK)
    })

    it('표식 안에서는 초점 요소와 그것을 감싼 칸(별점 등)의 테두리를 모두 감춤', () => {
        expect(INDEX_CSS).toContain('[data-pointer-focus] :focus-visible { outline: none; }')
        expect(INDEX_CSS).toContain('[data-pointer-focus] :is(span, label):has(:focus-visible) { outline: none; }')
    })
})
