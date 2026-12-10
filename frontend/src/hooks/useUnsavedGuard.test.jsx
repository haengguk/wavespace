import { fireEvent, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderWithProviders } from '../test/render'
import useUnsavedGuard from './useUnsavedGuard'

function Editor() {
    const [dirty, setDirty] = useState(false)
    const { pending, leave } = useUnsavedGuard(dirty)
    return (
        <>
            <button type="button" onClick={() => setDirty(true)}>고치기</button>
            <button type="button" onClick={() => setDirty(false)}>되돌리기</button>
            <button type="button" onClick={() => leave('/done')}>이동</button>
            {pending && <p>나갈지 확인</p>}
        </>
    )
}

// jsdom 기록은 테스트끼리 이어지므로 편집 화면 칸을 새로 쌓고 그 위의 칸 수로 확인
const startEditing = () => {
    window.history.pushState({ editor: true }, '')
    return window.history.length
}

describe('useUnsavedGuard', () => {
    let pops = 0
    const countPop = () => { pops += 1 }

    beforeEach(() => {
        pops = 0
        window.addEventListener('popstate', countPop)
    })

    afterEach(() => {
        window.removeEventListener('popstate', countPop)
    })

    it('편집을 되돌리면 경비 기록을 걷어 내 다른 화면에 갔다 와도 뒤로 가기 한 번에 이전 화면으로 감', async () => {
        const base = startEditing()
        const { events } = renderWithProviders(<Editor />)

        await events.click(screen.getByRole('button', { name: '고치기' }))
        expect(window.history.length).toBe(base + 1)
        expect(window.history.state.wavespaceGuard).toBe(true)

        await events.click(screen.getByRole('button', { name: '되돌리기' }))
        await waitFor(() => expect(pops).toBe(1))
        expect(window.history.state).toEqual({ editor: true })

        // 저장·되돌림 뒤 다른 화면으로 이동하면 걷어 낸 칸 자리를 덮어써 같은 주소 기록이 겹치지 않음
        window.history.pushState({ other: true }, '')
        expect(window.history.length).toBe(base + 1)

        window.history.back()
        await waitFor(() => expect(pops).toBe(2))
        expect(window.history.state).toEqual({ editor: true })
        window.history.back()
        await waitFor(() => expect(pops).toBe(3))
        expect(window.history.state?.editor).toBeUndefined()
    })

    it('걷어 내는 사이 다시 고치면 경비 기록을 다시 쌓아 뒤로 가기를 막음', async () => {
        const base = startEditing()
        renderWithProviders(<Editor />)

        fireEvent.click(screen.getByRole('button', { name: '고치기' }))
        fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
        fireEvent.click(screen.getByRole('button', { name: '고치기' }))

        await waitFor(() => expect(pops).toBe(1))
        expect(window.history.length).toBe(base + 1)
        expect(window.history.state.wavespaceGuard).toBe(true)

        window.history.back()
        expect(await screen.findByText('나갈지 확인')).toBeInTheDocument()
        expect(window.history.state.wavespaceGuard).toBe(true)
    })

    it('경비 기록을 걷어 내는 중에 나가면 그 이동이 끝난 뒤 편집 화면 기록을 대체', async () => {
        startEditing()
        const { getLocation } = renderWithProviders(<Editor />, { route: '/edit' })

        fireEvent.click(screen.getByRole('button', { name: '고치기' }))
        fireEvent.click(screen.getByRole('button', { name: '되돌리기' }))
        fireEvent.click(screen.getByRole('button', { name: '이동' }))

        await waitFor(() => expect(getLocation().pathname).toBe('/done'))
        expect(pops).toBe(1)
        expect(window.history.state).toEqual({ editor: true })
    })
})
