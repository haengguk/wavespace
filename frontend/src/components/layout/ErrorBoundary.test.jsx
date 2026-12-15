import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isChunkLoadError } from '../../utils/chunkError'
import { reloadPage } from '../../utils/reloadPage'
import ErrorBoundary from './ErrorBoundary'

vi.mock('../../utils/reloadPage', () => ({ reloadPage: vi.fn() }))

function Bomb({ shouldThrow = true, error = new Error('boom') }) {
    if (shouldThrow) throw error
    return <p>복구된 화면</p>
}

describe('ErrorBoundary', () => {
    let consoleErrorSpy

    beforeEach(() => {
        consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        window.sessionStorage.clear()
        reloadPage.mockClear()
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
        // Safari는 옛 주소가 첫 화면 HTML로 대신 올 때, Vite는 화면 CSS를 못 받았을 때
        expect(isChunkLoadError(new TypeError("'text/html' is not a valid JavaScript MIME type."))).toBe(true)
        expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/Foo.css'))).toBe(true)
        expect(isChunkLoadError(new Error('일반 오류'))).toBe(false)
    })

    it('Vite가 알린 preload 실패는 문구를 몰라도 청크 오류로 판별', () => {
        const error = new TypeError('Load failed')
        expect(isChunkLoadError(error)).toBe(false)

        window.dispatchEvent(Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: error }))

        expect(isChunkLoadError(error)).toBe(true)
        expect(reloadPage).not.toHaveBeenCalled()
    })

    describe('배포 뒤 옛 청크 실패', () => {
        const chunkError = new Error('Failed to fetch dynamically imported module: /assets/Foo.js')
        const renderAt = (path, node) => {
            window.history.replaceState(null, '', path)
            return <ErrorBoundary resetKey={path}>{node}</ErrorBoundary>
        }
        const broken = <Bomb error={chunkError} />

        afterEach(() => window.history.replaceState(null, '', '/'))

        it('한 번 자동으로 새로고침하고, 새로 열어도 또 실패하면 멈춰 안내를 보임. 다시 시도는 늘 새로고침', async () => {
            const user = userEvent.setup()
            const first = render(renderAt('/songs', broken))
            expect(reloadPage).toHaveBeenCalledTimes(1)
            first.unmount()

            render(renderAt('/songs', broken))
            expect(reloadPage).toHaveBeenCalledTimes(1)

            await user.click(screen.getByRole('button', { name: '다시 시도' }))
            expect(reloadPage).toHaveBeenCalledTimes(2)
        })

        it('새로고침으로 복구한 뒤 다른 화면을 거쳐 돌아와 다시 실패하면 한 번 더 새로고침', () => {
            render(renderAt('/songs', broken)).unmount()
            expect(reloadPage).toHaveBeenCalledTimes(1)

            const { rerender } = render(renderAt('/songs', <p>곡 찾기</p>))
            rerender(renderAt('/lists', <p>리스트</p>))
            rerender(renderAt('/songs', broken))

            expect(reloadPage).toHaveBeenCalledTimes(2)
        })
    })
})
