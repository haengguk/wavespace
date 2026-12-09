import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'

const isCanceled = (error, signal) => signal?.aborted || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError'

// 객체를 돌려주는 API를 불러옴. state는 loading | ready | error. url이 바뀌면 즉시 이전 데이터 초기화 및 요청 취소
export function useApiData(url) {
    const [prevUrl, setPrevUrl] = useState(url)
    const [data, setData] = useState(null)
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    if (url !== prevUrl) {
        setPrevUrl(url)
        setData(null)
        setState('loading')
    }

    useEffect(() => {
        // url이 없으면 선행 데이터를 기다리는 중이라 loading 유지
        if (!url) return undefined
        const controller = new AbortController()
        api.get(url, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                setData(response.data)
                setState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError(`Failed to fetch ${url}`, error)
                setState('error')
            })
        return () => controller.abort()
    }, [url, retryKey])

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    return { data, state, retry }
}
