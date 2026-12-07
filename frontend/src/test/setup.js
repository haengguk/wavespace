import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { installBrowserMocks, resetMediaQueries } from './browserMocks'

installBrowserMocks()

// 전역 API(globals)를 켜지 않으므로 Testing Library 자동 정리 대신 직접 등록
afterEach(() => {
    cleanup()
    // 가짜 타이머·고정 시각이 다음 테스트로 새지 않도록 복구
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
    resetMediaQueries()
})
