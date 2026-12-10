import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startActivity } from '../utils/pageActivity'
import useNearViewport from './useNearViewport'

let observers = []

class FakeObserver {
    constructor(callback) {
        this.callback = callback
        this.observe = vi.fn()
        this.disconnect = vi.fn()
        observers.push(this)
    }
}

function Probe() {
    const [ref, near] = useNearViewport({ lazy: true })
    return <div ref={ref}>{near ? '보임' : '대기'}</div>
}

describe('useNearViewport', () => {
    beforeEach(() => {
        observers = []
        vi.stubGlobal('IntersectionObserver', FakeObserver)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('위쪽 내용을 받는 중에는 관찰을 미루고, 받기가 끝나면 관찰해 가까워질 때 표시', () => {
        const done = startActivity()
        render(<Probe />)

        expect(observers).toHaveLength(0)
        expect(screen.getByText('대기')).toBeInTheDocument()

        act(() => done())
        expect(observers).toHaveLength(1)
        expect(observers[0].observe).toHaveBeenCalledTimes(1)

        act(() => observers[0].callback([{ isIntersecting: false }]))
        expect(screen.getByText('대기')).toBeInTheDocument()

        act(() => observers[0].callback([{ isIntersecting: true }]))
        expect(screen.getByText('보임')).toBeInTheDocument()
        expect(observers[0].disconnect).toHaveBeenCalled()
    })
})
