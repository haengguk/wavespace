import { useEffect, useState } from 'react'
import api from '../api/axios'
import { logError } from '../utils/logError'
import { sortProviders } from '../utils/socialLogin'

// 켜진 제공자는 서버를 다시 시작하지 않는 한 바뀌지 않으므로 화면을 오가도 한 번만 조회. 실패는 담아 두지 않아 다음 화면에서 다시 시도
let cached = null
let inflight = null

const loadProviders = () => {
    if (cached) return Promise.resolve(cached)
    if (!inflight) {
        inflight = api.get('/api/auth/providers')
            .then((response) => {
                cached = Array.isArray(response.data) ? sortProviders(response.data) : []
                return cached
            })
            .finally(() => { inflight = null })
    }
    return inflight
}

// null은 아직 모르는 상태. 조회에 실패하면 버튼 없이 이메일 로그인만 보이도록 빈 목록
export default function useSocialProviders() {
    const [providers, setProviders] = useState(cached)

    useEffect(() => {
        if (cached) return undefined
        let active = true
        loadProviders()
            .then((list) => { if (active) setProviders(list) })
            .catch((error) => {
                logError('소셜 로그인 제공자를 불러오지 못했습니다.', error)
                if (active) setProviders([])
            })
        return () => { active = false }
    }, [])

    return providers
}
