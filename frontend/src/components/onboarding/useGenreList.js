import { useCallback, useEffect, useState } from 'react'
import { logError } from '../../utils/logError'
import { fetchGenres } from './genreMood'

// 고를 수 있는 장르 목록. 타일(1단계)과 스테이지의 장르 이름(모든 단계)이 함께 사용.
// 내 정보를 못 받은 화면에서 함께 실패해 다시 시도 뒤에도 오류로 남지 않도록 enabled부터 요청
export default function useGenreList(enabled) {
    const [genres, setGenres] = useState([])
    const [state, setState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)

    useEffect(() => {
        if (!enabled) return undefined
        let active = true
        fetchGenres()
            .then((list) => {
                if (!active) return
                setGenres(list.map(({ code, label }) => ({ code, label })))
                setState('ready')
            })
            .catch((error) => {
                logError('장르 목록을 불러오지 못했습니다.', error)
                if (active) setState('error')
            })
        return () => { active = false }
    }, [enabled, retryKey])

    const retry = useCallback(() => {
        setState('loading')
        setRetryKey((key) => key + 1)
    }, [])

    return { genres, state, retry }
}
