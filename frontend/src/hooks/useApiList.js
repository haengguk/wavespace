import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'

// 목록 API의 content 배열을 불러온다. state는 loading | ready | error.
export function useApiList(url, select = (items) => items) {
    const [items, setItems] = useState([])
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        // url이 없으면 선행 데이터를 기다리는 중이라 loading을 유지한다.
        if (!url) return undefined
        let active = true
        api.get(url)
            .then((response) => {
                if (!active) return
                const list = Array.isArray(response.data) ? response.data : response.data.content
                if (!Array.isArray(list)) throw new Error('목록 형식이 아닙니다')
                setItems(select(list))
                setState('ready')
            })
            .catch((error) => {
                logError(`Failed to fetch ${url}`, error)
                if (active) setState('error')
            })
        return () => { active = false }
        // select는 호출부에서 모듈 상수로 넘기므로 의존성에서 제외한다.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url, retryKey])

    const retry = () => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }

    return { items, state, retry }
}
