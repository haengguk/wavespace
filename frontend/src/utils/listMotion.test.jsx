import { useState } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import useEnterRow from '../hooks/useEnterRow'
import { closeRow, openRow, slideItems } from './listMotion'

const animated = () => Element.prototype.animate.mock.contexts.map((node) => node.textContent)
const reduceMotion = (matches) => vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: matches && query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {},
}))

describe('목록 모션', () => {
    beforeEach(() => {
        Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve(), cancel: vi.fn() }))
    })
    afterEach(() => {
        delete Element.prototype.animate
        vi.restoreAllMocks()
    })

    it('움직임 줄이기에서는 움직이지 않고 바로 바꿈', async () => {
        reduceMotion(true)
        const row = document.createElement('li')
        openRow(row)
        await closeRow(row)
        const change = vi.fn()
        slideItems(document.createElement('ul'), change)

        expect(change).toHaveBeenCalledOnce()
        expect(Element.prototype.animate).not.toHaveBeenCalled()
    })

    it('지울 줄이 화면에 없어도 다음 처리로 넘어감', async () => {
        await expect(closeRow(null)).resolves.toBeUndefined()
    })

    function Rows() {
        const { listRef, enter } = useEnterRow()
        const [ids, setIds] = useState(['a', 'b'])
        const [open, setOpen] = useState(true)
        return (
            <>
                {open && <ul ref={listRef}>{ids.map((id) => <li key={id} data-row={id}>{id}</li>)}</ul>}
                <button type="button" onClick={() => { enter('new'); setIds(['new', ...ids]) }}>등록</button>
                <button type="button" onClick={() => setIds([...ids, 'c', 'd'])}>더 보기</button>
                <button type="button" onClick={() => setOpen(!open)}>탭</button>
            </>
        )
    }
    const press = (name) => userEvent.click(screen.getByRole('button', { name }))

    it('방금 더한 줄만 한 번 열리고, 처음 그린 줄과 더 보기로 늘어난 줄은 그대로', async () => {
        reduceMotion(false)
        render(<Rows />)
        expect(animated()).toEqual([])
        await press('등록')
        expect(animated()).toEqual(['new'])
        await press('더 보기')
        await press('탭')
        await press('탭')
        expect(animated()).toEqual(['new'])
    })

    it('탭이 닫힌 동안 더한 줄은 탭을 열 때 움직이지 않음', async () => {
        reduceMotion(false)
        render(<Rows />)
        await press('탭')
        await press('등록')
        await press('탭')
        expect(animated()).toEqual([])
    })

    it('순서를 바꾸면 자리가 바뀐 줄만 원래 자리에서 미끄러짐', () => {
        reduceMotion(false)
        let swap
        function Sortable() {
            const [ids, setIds] = useState(['a', 'b', 'c'])
            return (
                <ol onClick={(event) => { swap(event.currentTarget, () => setIds(['b', 'a', 'c'])) }}>
                    {ids.map((id) => <li key={id}>{id}</li>)}
                </ol>
            )
        }
        swap = slideItems
        render(<Sortable />)
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
            return { left: 0, top: [...this.parentElement.children].indexOf(this) * 50 }
        })
        act(() => screen.getByRole('list').click())

        expect(animated()).toEqual(['b', 'a'])
        const [[from]] = Element.prototype.animate.mock.calls
        expect(from[0].transform).toBe('translate(0px, 50px)')
    })
})
