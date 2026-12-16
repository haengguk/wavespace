import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Reveal from './Reveal'
import { setMediaMatches } from '../../test/browserMocks'
import StaggerGroup from './StaggerGroup'

// 직접 화면 진입을 알리는 관찰기
let notify = null
class ManualObserver {
    constructor(callback) {
        notify = (entry) => callback([entry])
    }

    observe() {}

    disconnect() {}
}

describe('랜딩 등장 묶음', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
        notify = null
    })

    it('관찰기가 없는 환경에서는 처음부터 보임', () => {
        vi.stubGlobal('IntersectionObserver', undefined)
        render(<StaggerGroup data-testid="group"><p className="lv-st">제목</p></StaggerGroup>)
        expect(screen.getByTestId('group')).toHaveAttribute('data-in')
    })

    it('15% 미만으로 걸치면 숨긴 채 두고, 15%가 들어오면 등장한 뒤 다시 숨기지 않음', () => {
        vi.stubGlobal('IntersectionObserver', ManualObserver)
        render(<StaggerGroup data-testid="group"><p className="lv-st">제목</p></StaggerGroup>)
        const group = screen.getByTestId('group')
        expect(group).not.toHaveAttribute('data-in')

        act(() => notify({ isIntersecting: true, intersectionRatio: 0.05, intersectionRect: { height: 20 } }))
        expect(group).not.toHaveAttribute('data-in')

        act(() => notify({ isIntersecting: true, intersectionRatio: 0.2, intersectionRect: { height: 200 } }))
        expect(group).toHaveAttribute('data-in')
        act(() => notify({ isIntersecting: false, intersectionRatio: 0, intersectionRect: { height: 0 } }))
        expect(group).toHaveAttribute('data-in')
    })

    it('화면보다 큰 블록은 비율이 낮아도 화면 높이의 15%를 채우면 등장', () => {
        vi.stubGlobal('IntersectionObserver', ManualObserver)
        render(<Reveal data-testid="block" media>표</Reveal>)
        act(() => notify({ isIntersecting: true, intersectionRatio: 0.1, intersectionRect: { height: window.innerHeight * 0.2 } }))
        expect(screen.getByTestId('block')).toHaveAttribute('data-in')
        expect(screen.getByTestId('block')).toHaveAttribute('data-media')
    })

    it('immediate 묶음은 스크롤 없이 다음 프레임들에 등장', async () => {
        vi.stubGlobal('IntersectionObserver', ManualObserver)
        render(<StaggerGroup immediate data-testid="hero"><h1 className="lv-st">제목</h1></StaggerGroup>)
        const hero = screen.getByTestId('hero')
        expect(hero).not.toHaveAttribute('data-in')
        await act(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        expect(hero).toHaveAttribute('data-in')
    })
})

describe('세로로 쌓이는 폭의 등장', () => {
    const observers = []
    class ListObserver {
        constructor(callback) {
            this.callback = callback
            this.nodes = new Set()
            observers.push(this)
        }

        observe(node) { this.nodes.add(node) }

        unobserve(node) { this.nodes.delete(node) }

        disconnect() { this.nodes.clear() }
    }

    const SEEN = { isIntersecting: true, intersectionRatio: 0.5, intersectionRect: { height: 200 } }
    const enter = (...nodes) => act(() => {
        const observer = observers.find(({ nodes: watched }) => watched.has(nodes[0]))
        observer.callback(nodes.map((target) => ({ ...SEEN, target })))
    })

    const renderGroup = (extra = null) => (
        <StaggerGroup data-testid="group">
            <h2 className="lv-st" style={{ '--i': 0 }}>제목</h2>
            <p className="lv-st" style={{ '--i': 2 }}>그림</p>
            <p className="lv-st" style={{ '--i': 3 }}>단추</p>
            {extra}
        </StaggerGroup>
    )

    afterEach(() => {
        vi.unstubAllGlobals()
        observers.length = 0
    })

    it('묶음이 보여도 요소마다 화면에 들어올 때 등장하고, 함께 들어온 것끼리만 순서 간격을 둠', () => {
        vi.stubGlobal('IntersectionObserver', ListObserver)
        setMediaMatches('(max-width: 1023px)', true)
        const { rerender } = render(renderGroup())
        const [title, picture, button] = ['제목', '그림', '단추'].map((text) => screen.getByText(text))

        enter(screen.getByTestId('group'))
        expect(title).toHaveAttribute('data-wait')

        enter(title)
        expect(title).not.toHaveAttribute('data-wait')
        expect(picture).toHaveAttribute('data-wait')

        enter(picture, button)
        expect(picture).not.toHaveAttribute('data-wait')
        expect(button.style.getPropertyValue('--from')).toBe('2')

        // 탭을 바꿔 새로 그린 내용은 전환 없이 바로 보임
        rerender(renderGroup(<p className="lv-st">새 패널</p>))
        expect(screen.getByText('새 패널')).not.toHaveAttribute('data-wait')
    })

    it('나란히 놓이는 넓은 폭은 묶음째 등장', () => {
        vi.stubGlobal('IntersectionObserver', ListObserver)
        render(renderGroup())

        enter(screen.getByTestId('group'))

        expect(screen.getByTestId('group')).toHaveAttribute('data-in')
        expect(screen.getByText('그림')).not.toHaveAttribute('data-wait')
    })
})
