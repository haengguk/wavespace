import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSearchResults } from '../../hooks/useSearchResults'
import { setReducedMotion } from '../../test/browserMocks'
import { renderWithProviders } from '../../test/render'
import LazyCommandPalette, { PaletteDraft } from './LazyCommandPalette'

// 팔레트 청크 도착 시점을 테스트가 정함
const chunk = vi.hoisted(() => {
    let release
    const arrived = new Promise((resolve) => { release = resolve })
    return { arrived, release: () => release() }
})

vi.mock('./CommandPalette', async (importOriginal) => {
    await chunk.arrived
    return importOriginal()
})
vi.mock('../../hooks/useSearchResults', () => ({ useSearchResults: vi.fn() }))
vi.mock('../../hooks/useApiData', () => ({ useApiData: () => ({ data: null, state: 'error' }) }))

const EMPTY = { albums: [], songs: [], artists: [], people: [], lists: [], loading: { songs: false, albums: false, people: false, lists: false }, error: false, peopleError: false, listsError: false, stale: false }
const DRAFT_NAME = '곡, 아티스트, 앨범, 회원, 리스트 이름 검색'
const READY_TEXT = '검색을 준비하고 있습니다.'

describe('LazyCommandPalette', () => {
    beforeEach(() => {
        setReducedMotion(true)
        useSearchResults.mockReset()
        useSearchResults.mockReturnValue(EMPTY)
    })

    it('팔레트를 받는 동안 친 글자와 커서를 받아 두었다가 팔레트에 이어 주고, 받은 뒤에는 바로 팔레트를 엶', async () => {
        // 브라우저는 창이 열리는 순간의 초점을 기억했다가 닫을 때 되돌림
        const focusedAtOpen = []
        const showModal = HTMLDialogElement.prototype.showModal
        vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function open() {
            focusedAtOpen.push(document.activeElement)
            showModal.call(this)
        })
        const trigger = document.createElement('button')
        document.body.append(trigger)
        trigger.focus()
        const { events, unmount } = renderWithProviders(<LazyCommandPalette onClose={() => {}} />)

        const draft = screen.getByRole('textbox', { name: DRAFT_NAME })
        expect(draft).toHaveFocus()
        expect(draft).toHaveAccessibleDescription(READY_TEXT)
        await events.type(draft, 'aespa')
        draft.setSelectionRange(2, 2)

        await act(async () => { chunk.release() })

        const input = await screen.findByRole('combobox')
        expect(input).toHaveValue('aespa')
        expect(input).toHaveFocus()
        expect([input.selectionStart, input.selectionEnd]).toEqual([2, 2])
        expect(screen.queryByText(READY_TEXT)).toBeNull()
        expect(document.querySelectorAll('dialog')).toHaveLength(1)
        expect(document.querySelector('dialog')).toHaveClass('mb-dialog-instant')
        // 대체 입력칸에서 넘어온 팔레트도 처음 누른 단추로 돌아감
        expect(focusedAtOpen).toEqual([trigger, trigger])
        trigger.remove()
        expect(useSearchResults).toHaveBeenLastCalledWith('aespa', expect.any(Object))

        await events.keyboard('!')
        expect(input).toHaveValue('ae!spa')

        unmount()
        renderWithProviders(<LazyCommandPalette onClose={() => {}} />)
        expect(screen.getByRole('combobox')).toHaveFocus()
        expect(screen.queryByText(READY_TEXT)).toBeNull()
        expect(document.querySelector('dialog')).not.toHaveClass('mb-dialog-instant')
    })
})

describe('PaletteDraft', () => {
    const renderDraft = (props) => {
        const onHandoff = vi.fn()
        const view = render(<PaletteDraft ready={false} onHandoff={onHandoff} onClose={() => {}} {...props} />)
        const setReady = () => view.rerender(<PaletteDraft ready onHandoff={onHandoff} onClose={() => {}} {...props} />)
        return { onHandoff, setReady, input: screen.getByRole('textbox', { name: DRAFT_NAME }) }
    }

    it('한글 조합 중에 팔레트가 도착하면 조합이 끝날 때까지 넘기지 않고, 다음 글자 조합이 곧바로 이어지면 계속 기다림', () => {
        vi.useFakeTimers()
        const { onHandoff, setReady, input } = renderDraft()

        fireEvent.compositionStart(input)
        fireEvent.change(input, { target: { value: '아이' } })
        setReady()
        act(() => { vi.advanceTimersByTime(600) })
        expect(onHandoff).not.toHaveBeenCalled()

        fireEvent.compositionEnd(input)
        fireEvent.compositionStart(input)
        fireEvent.change(input, { target: { value: '아이유' } })
        act(() => { vi.advanceTimersByTime(600) })
        expect(onHandoff).not.toHaveBeenCalled()

        fireEvent.compositionEnd(input)
        act(() => { vi.advanceTimersByTime(0) })
        expect(onHandoff).toHaveBeenCalledTimes(1)
        expect(onHandoff).toHaveBeenCalledWith(expect.objectContaining({ query: '아이유', selectionStart: 3, selectionEnd: 3 }))
    })

    it('조합이 멈춘 채 입력이 없으면 잠시 뒤 넘김', () => {
        vi.useFakeTimers()
        const { onHandoff, setReady, input } = renderDraft()

        fireEvent.compositionStart(input)
        fireEvent.change(input, { target: { value: '재즈' } })
        setReady()
        act(() => { vi.advanceTimersByTime(699) })
        expect(onHandoff).not.toHaveBeenCalled()

        act(() => { vi.advanceTimersByTime(1) })
        expect(onHandoff).toHaveBeenCalledWith(expect.objectContaining({ query: '재즈' }))
    })

    it('닫는 중에 팔레트가 도착하면 넘기지 않음', () => {
        vi.useFakeTimers()
        const { onHandoff, setReady } = renderDraft()

        fireEvent.click(screen.getByRole('button', { name: /검색 닫기/ }))
        setReady()
        act(() => { vi.advanceTimersByTime(1000) })

        expect(onHandoff).not.toHaveBeenCalled()
    })

    it('닫기 단추는 팔레트와 같이 좁은 화면에서 보이는 "취소", 넓은 화면에서 "Esc 검색 닫기"가 이름이고 입력 행에 포커스 고리', () => {
        const { input } = renderDraft()
        const close = screen.getByRole('button', { name: /검색 닫기/ })
        expect(close).not.toHaveAttribute('aria-label')

        // jsdom은 미디어 쿼리를 계산하지 않아 그 폭에서 숨는 규칙만 직접 적용
        const style = document.createElement('style')
        document.head.appendChild(style)
        style.textContent = `.${CSS.escape('hidden')} { display: none; }`
        expect(screen.getByRole('button', { name: '취소' })).toBe(close)
        style.textContent = `.${CSS.escape('md:[@media(hover:hover)]:hidden')} { display: none; }`
        expect(screen.getByRole('button', { name: 'Esc 검색 닫기' })).toBe(close)
        style.remove()

        expect(input.parentElement).toHaveClass('[[data-tabbing]_&:has(input:focus-visible)]:outline-mb-accent', '[[data-tabbing]_&:has(input:focus-visible)]:outline-offset-[-2px]')
    })
})
