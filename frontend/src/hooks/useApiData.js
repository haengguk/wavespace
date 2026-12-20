import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'

export const isCanceled = (error, signal) => signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'

// 객체를 돌려주는 API를 불러옴. state는 loading | ready | error. url이 바뀌면 즉시 이전 데이터 초기화 및 요청 취소.
// errorStatus는 실패한 응답의 상태 코드(없음·주소 오류와 네트워크 실패 구분용), 응답 자체가 없으면 null
export function useApiData(url) {
    const [prevUrl, setPrevUrl] = useState(url)
    const [data, setData] = useState(null)
    const [state, setState] = useState('loading')
    const [errorStatus, setErrorStatus] = useState(null)
    const [retryKey, setRetryKey] = useState(0)

    if (url !== prevUrl) {
        setPrevUrl(url)
        setData(null)
        setState('loading')
        setErrorStatus(null)
    }

    useEffect(() => {
        // url이 없으면 선행 데이터를 기다리는 중이라 loading 유지
        if (!url) return undefined
        const controller = new AbortController()
        api.get(url, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setData(response.data)
                setErrorStatus(null)
                setState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError(`Failed to fetch ${url}`, error)
                setErrorStatus(error.response?.status ?? null)
                setState('error')
            })
        return () => controller.abort()
    }, [url, retryKey])

    const retry = () => {
        setState('loading')
        setErrorStatus(null)
        setRetryKey((key) => key + 1)
    }

    // 켜고 끄는 단추처럼 응답을 기다리지 않고 받은 값만 고칠 때 사용
    return { data, state, errorStatus, retry, mutate: setData }
}
