import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'

// 객체를 돌려주는 API를 불러온다. state는 loading | ready | error.
export function useApiData(url) {
    const [data, setData] = useState(null)
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        // url이 없으면 선행 데이터를 기다리는 중이라 loading을 유지
        if (!url) return undefined
        let active = true
        api.get(url)
            .then((response) => {
                if (!active) return
                setData(response.data)
                setState('ready')
            })
            .catch((error) => {
                logError(`Failed to fetch ${url}`, error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [url, retryKey])

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    return { data, state, retry }
}
