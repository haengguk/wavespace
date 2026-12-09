import { Component } from 'react'
import { hideBootSplash } from '../../utils/bootSplash'
import { logError } from '../../utils/logError'
import { Button } from '../ui'

const CHUNK_RELOAD_KEY = 'mb-chunk-reload'
const CHUNK_ERROR_PATTERN = /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i

export function isChunkLoadError(error) {
    if (!error) return false
    return error.name === 'ChunkLoadError' || CHUNK_ERROR_PATTERN.test(error.message || '')
}

// 같은 경로에서 한 번만 새로고침. 새로고침을 시작했으면 true
function reloadOncePerPath() {
    try {
        const path = window.location.pathname
        if (window.sessionStorage.getItem(CHUNK_RELOAD_KEY) === path) return false
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, path)
        window.location.reload()
        return true
    } catch {
        // sessionStorage 사용 불가 시 안내 화면으로 폴백
        return false
    }
}

// 렌더링·지연 로딩 청크 오류를 잡아 흰 화면 방지. 배포 직후 구버전 청크 실패는 경로당 1회 자동 새로고침
export default class ErrorBoundary extends Component {
    constructor(props) {
        super(props)
        this.state = { error: null }
    }

    static getDerivedStateFromError(error) {
        return { error }
    }

    componentDidCatch(error, info) {
        logError('화면 렌더링 오류', { error, componentStack: info?.componentStack })
        if (isChunkLoadError(error) && reloadOncePerPath()) return
        // 부팅 중 오류면 시작 화면(z 100)이 이 안내를 덮은 채 남으므로 바로 걷어 냄
        hideBootSplash()
    }

    componentDidUpdate(prevProps) {
        if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
            this.setState({ error: null })
        }
    }

    handleRetry = () => {
        const chunkError = isChunkLoadError(this.state.error)
        if (chunkError) {
            window.location.reload()
            return
        }
        this.setState({ error: null })
    }

    handleHome = () => {
        this.setState({ error: null })
        window.location.assign('/')
    }

    render() {
        if (!this.state.error) return this.props.children

        return (
            <div role="alert" className="mx-auto flex min-h-[50dvh] max-w-[480px] flex-col items-center justify-center px-4 py-16 text-center">
                <h1 className="text-headline-sm font-bold text-mb-text">화면을 불러오는 중 문제가 발생했습니다</h1>
                <p className="mt-2 text-body text-mb-text-2">
                    일시적인 오류이거나 새 버전이 배포되었을 수 있습니다. 다시 시도하거나 홈으로 이동해 주세요.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    <Button onClick={this.handleRetry}>다시 시도</Button>
                    <Button variant="secondary" onClick={this.handleHome}>홈으로 이동</Button>
                </div>
            </div>
        )
    }
}
