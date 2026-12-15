import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { isCanceled } from './useApiData'

// 목록 API의 content 배열 조회. state는 loading | ready | error. url이 바뀌면 이전 요청 취소
export function useApiList(url, select = (items) => items) {
    const [items, setItems] = useState([])
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        // url이 없으면 선행 데이터를 기다리는 중이라 loading을 유지한다.
        if (!url) return undefined
        const controller = new AbortController()
        api.get(url, { signal: controller.signal })
            .then((response) => {
                if (controller.signal.aborted) return
                const list = Array.isArray(response.data) ? response.data : response.data.content
                if (!Array.isArray(list)) throw new Error('목록 형식이 아닙니다')
                setItems(select(list))
                setState('ready')
            })
            .catch((error) => {
                if (isCanceled(error, controller.signal)) return
                logError(`Failed to fetch ${url}`, error)
                setState('error')
            })
        return () => controller.abort()
        // select는 호출부에서 모듈 상수로 넘기므로 의존성에서 제외한다.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url, retryKey])

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    return { items, state, retry }
}
