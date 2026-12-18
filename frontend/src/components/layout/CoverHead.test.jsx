import { act, render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FALLBACK_LIGHT, PHOTO_TONE } from '../../utils/coverTone'
import CoverHead from './CoverHead'
import { coverBarStyle, setCoverHead, useCoverHeadState } from './coverHeadStore'

describe('CoverHead', () => {
    it('머리 변수를 자기 style에 넣고, 막대가 따를 머리 색을 알림', () => {
        const state = renderHook(() => useCoverHeadState())
        const { unmount } = render(
            <CoverHead cover="https://media.wavespace.site/lists/1.webp" aria-label="곡 머리">
                <h1>제목</h1>
            </CoverHead>,
        )

        const head = screen.getByRole('region', { name: '곡 머리' })
        expect(head).toHaveClass('mb-cover-head')
        expect(head.style.getPropertyValue('--mb-cover')).toBe('#f3f4f6')
        expect(head).toHaveAttribute('data-tone', 'light')
        expect(state.result.current.tone).toBe(FALLBACK_LIGHT)
        expect(state.result.current.overHead).toBe(true)

        unmount()
        expect(state.result.current.tone).toBeNull()
    })

    it('사진 머리는 정한 색으로 고정되고 맨 위에서 막대 바탕을 비움', () => {
        const state = renderHook(() => useCoverHeadState())
        const { rerender } = render(<CoverHead tone={PHOTO_TONE} underBar aria-label="사진 머리" />)

        const head = screen.getByRole('region', { name: '사진 머리' })
        expect(head).toHaveClass('mb-under-bar')
        expect(head).toHaveAttribute('data-tone', 'dark')
        expect(state.result.current).toMatchObject({ tone: PHOTO_TONE, clearBar: true })

        rerender(<CoverHead aria-label="사진 머리" />)
        expect(screen.getByRole('region', { name: '사진 머리' })).not.toHaveClass('mb-under-bar')
        expect(state.result.current.clearBar).toBe(false)
    })

    it('머리 끝이 탭바 가운데보다 아래인 동안은 하단 막대도, 상단 막대보다 아래인 동안은 상단 막대도 머리 위로 알림', () => {
        const observers = []
        vi.stubGlobal('IntersectionObserver', class {
            constructor(callback, { root, rootMargin }) { Object.assign(this, { callback, root, rootMargin }); observers.push(this) }
            observe() {}
            disconnect() {}
        })
        try {
            const state = renderHook(() => useCoverHeadState())
            const { unmount } = render(<CoverHead tone={PHOTO_TONE} aria-label="머리" />)
            const [dock, bar] = ['1000000px 0px -44px 0px', '-64px 0px 1000000px 0px'].map((margin) => observers.find((item) => item.rootMargin === margin))
            expect(state.result.current).toMatchObject({ overHead: true, overDock: false })
            // 다른 출처의 iframe에서는 root가 문서일 때만 여백이 적용됨
            expect([dock.root, bar.root]).toEqual([document, document])

            act(() => dock.callback([{ isIntersecting: false }]))
            expect(state.result.current.overDock).toBe(true)
            act(() => dock.callback([{ isIntersecting: true }]))
            expect(state.result.current.overDock).toBe(false)
            act(() => bar.callback([{ isIntersecting: false }]))
            expect(state.result.current.overHead).toBe(false)

            act(() => dock.callback([{ isIntersecting: false }]))
            unmount()
            expect(state.result.current).toMatchObject({ tone: null, overDock: false })
        } finally {
            vi.unstubAllGlobals()
        }
    })

    it('사진이 붙는 순간에만 안쪽 단추의 색 전환을 끄고 바로 되돌림', () => {
        const flushed = []
        const spy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function read() {
            flushed.push({ snap: this.hasAttribute('data-snap'), tone: this.dataset.tone })
            return 0
        })
        try {
            const { rerender } = render(<CoverHead aria-label="머리" />)
            expect(flushed).toEqual([])

            // 새 색이 들어간 뒤, 전환을 끈 채로 한 번 계산
            rerender(<CoverHead tone={PHOTO_TONE} underBar aria-label="머리" />)
            expect(flushed).toEqual([{ snap: true, tone: 'dark' }])
            expect(screen.getByRole('region', { name: '머리' })).not.toHaveAttribute('data-snap')
        } finally {
            spy.mockRestore()
        }
    })

    it('막대는 머리 글자색 체계로 글자·hover·로고·주 버튼을 바꿈', () => {
        const dark = { vars: { '--mb-on-cover': '#ffffff', '--mb-on-cover-2': 'rgba(255, 255, 255, 0.78)', '--mb-on-cover-hover': 'rgba(255, 255, 255, 0.12)', '--mb-head-btn': '#ffffff', '--mb-head-btn-ink': '#111111' } }
        expect(coverBarStyle(dark)).toMatchObject({
            '--mb-text': '#ffffff',
            '--mb-logo': '#ffffff',
            '--mb-accent': '#ffffff',
            '--mb-accent-ink': '#111111',
        })
    })

    it('색 머리 위 채운 단추는 올리면 한 단계 진해짐', () => {
        const style = coverBarStyle(FALLBACK_LIGHT)
        expect(style['--mb-surface-3']).not.toBe(style['--mb-surface-2'])
        expect(style['--mb-accent-hover']).not.toBe(style['--mb-accent'])
    })

    it('나중에 쓴 머리가 앞선 머리를 대신함', () => {
        const state = renderHook(() => useCoverHeadState())
        act(() => setCoverHead('first', { tone: FALLBACK_LIGHT }))
        act(() => setCoverHead('second', { tone: null }))
        expect(state.result.current.owner).toBe('second')
    })
})
