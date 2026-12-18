import { useCallback, useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { isCanceled } from './useApiData'

// 주소가 바뀌어도 이전 결과를 지우지 않고 새 응답이 올 때까지 남겨 둠(busy). changed는 첫 응답 이후의 교체 여부.
// forbidden은 권한이 사라진 403 응답(관리 화면이 404로 돌리는 근거), errorStatus는 실패한 응답의 상태 코드.
// 주소가 바뀌면 이전 요청 취소. reload는 화면을 그대로 둔 채 같은 주소를 다시 받고, 실패하면 보던 목록 유지
export function useRetainedData(url, failMessage) {
    const [result, setResult] = useState({ url: null, data: null, error: false, changed: false, forbidden: false, errorStatus: null })
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        api.get(url, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setResult((prev) => ({ url, data: response.data, error: false, changed: prev.url === url ? prev.changed : prev.data !== null, forbidden: false, errorStatus: null }))
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError(failMessage, error)
                setResult((prev) => (prev.url === url && prev.data !== null && !prev.error
                    ? prev
                    : { ...prev, url, error: true, forbidden: error.response?.status === 403, errorStatus: error.response?.status ?? null }))
            })
        return () => controller.abort()
    }, [url, retryKey, failMessage])

    const retry = () => {
        setResult((prev) => ({ ...prev, url: null, error: false }))
        setRetryKey((key) => key + 1)
    }

    const reload = useCallback(() => setRetryKey((key) => key + 1), [])

    return { ...result, busy: result.url !== url, retry, reload }
}
