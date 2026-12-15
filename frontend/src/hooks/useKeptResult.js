import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { isCanceled } from './useApiData'

// 조건이 바뀌어도 이전 결과를 지우지 않고 새 응답이 올 때까지 흐리게 둠. 첫 로딩만 스켈레톤.
// changed는 이전 결과가 있던 자리에 새 결과가 들어왔다는 뜻(위로 올라오는 전환용). 첫 표시는 불투명도만.
// url이 null이면 요청하지 않고 기다림(로딩 상태 유지). 조건이 바뀌면 이전 요청 취소
export function useKeptResult(url, errorMessage) {
    const [result, setResult] = useState({ url: null, data: null, error: false, changed: false })
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        if (url === null) return undefined
        const controller = new AbortController()
        api.get(url, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setResult((prev) => ({ url, data: response.data, error: false, changed: prev.data !== null }))
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError(errorMessage, error)
                setResult((prev) => ({ ...prev, url, error: true }))
            })
        return () => controller.abort()
    }, [url, retryKey, errorMessage])

    const retry = () => {
        setResult((prev) => ({ ...prev, url: null, error: false }))
        setRetryKey((key) => key + 1)
    }

    return { ...result, busy: result.url !== url, retry }
}
