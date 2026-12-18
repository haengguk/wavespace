import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { installBrowserMocks, resetMediaQueries } from './browserMocks'

installBrowserMocks()

// 테스트에서 iTunes 같은 외부 주소로 실제 요청이 나가지 않도록 차단. 필요한 테스트는 직접 흉내
globalThis.fetch = () => Promise.reject(new TypeError('테스트에서는 외부 요청을 보내지 않음'))

// findBy·waitFor 대기 상한. 부하가 걸리면 지연 로딩·첫 변환이 3초도 넘기는 일이 있어 10초. 조건이 맞으면 바로 끝나므로 평소 실행 시간은 그대로.
// 테스트 하나의 상한(vite.config.js의 testTimeout)보다 짧아야 무엇을 기다리다 실패했는지 알 수 있음
configure({ asyncUtilTimeout: 10000 })

// 전역 API(globals)를 켜지 않으므로 Testing Library 자동 정리 대신 직접 등록
afterEach(() => {
    cleanup()
    // 가짜 타이머·고정 시각이 다음 테스트로 새지 않도록 복구
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
    resetMediaQueries()
})
