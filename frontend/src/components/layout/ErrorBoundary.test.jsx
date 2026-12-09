import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ErrorBoundary, { isChunkLoadError } from './ErrorBoundary'

function Bomb({ shouldThrow = true, error = new Error('boom') }) {
    if (shouldThrow) throw error
    return <p>복구된 화면</p>
}

describe('ErrorBoundary', () => {
    let consoleErrorSpy

    beforeEach(() => {
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        window.sessionStorage.clear()
    })

    afterEach(() => {
        consoleErrorSpy.mockRestore()
    })

    it('자식 렌더링 오류 시 안내 화면을 보여 주고 다시 시도로 복구 가능', async () => {
        const user = userEvent.setup()
        let fail = true
        function Recoverable() {
            return <Bomb shouldThrow={fail} />
        }

        render(
            <ErrorBoundary>
                <Recoverable />
            </ErrorBoundary>,
        )

        expect(screen.getByRole('alert')).toBeInTheDocument()
        expect(screen.getByRole('heading', { name: '화면을 불러오는 중 문제가 발생했습니다' })).toBeInTheDocument()

        fail = false
        await user.click(screen.getByRole('button', { name: '다시 시도' }))

        expect(screen.getByText('복구된 화면')).toBeInTheDocument()
    })

    it('resetKey가 바뀌면 오류 상태를 자동으로 초기화', () => {
        const { rerender } = render(
            <ErrorBoundary resetKey="/a">
                <Bomb shouldThrow />
            </ErrorBoundary>,
        )
        expect(screen.getByRole('alert')).toBeInTheDocument()

        rerender(
            <ErrorBoundary resetKey="/b">
                <Bomb shouldThrow={false} />
            </ErrorBoundary>,
        )
        expect(screen.getByText('복구된 화면')).toBeInTheDocument()
    })

    it('부팅 중 오류면 안내를 덮고 있는 시작 화면을 걷어 냄', () => {
        const splash = document.createElement('div')
        splash.id = 'boot-splash'
        document.body.append(splash)

        render(
            <ErrorBoundary>
                <Bomb shouldThrow />
            </ErrorBoundary>,
        )

        expect(screen.getByRole('alert')).toBeInTheDocument()
        expect(splash).toHaveAttribute('data-hiding')
        splash.remove()
    })

    it('동적 청크 로딩 오류 패턴을 정확히 판별', () => {
        expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/Foo.js'))).toBe(true)
        expect(isChunkLoadError(Object.assign(new Error('chunk'), { name: 'ChunkLoadError' }))).toBe(true)
        expect(isChunkLoadError(new Error('일반 오류'))).toBe(false)
    })
})
