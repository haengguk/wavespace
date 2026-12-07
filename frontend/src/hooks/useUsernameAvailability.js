import { useEffect, useState } from 'react'
import api from '../api/axios'
import { validateUsername } from '../utils/credentialRules'

const DEBOUNCE_MS = 400
const IDLE = { status: 'idle', message: '' }
const CHECKING = { status: 'checking', message: '' }

// 입력을 멈추면 서버에 사용 가능 여부를 물음. 형식이 틀렸거나 skip이면 묻지 않음.
// 결과는 안내용이고 최종 판단은 제출 때 서버가 함
export default function useUsernameAvailability(username, { skip = false } = {}) {
    const [result, setResult] = useState({ name: null, status: 'idle', message: '' })
    const shouldCheck = !skip && Boolean(username) && !validateUsername(username)

    useEffect(() => {
        if (!shouldCheck) return undefined
        const controller = new AbortController()
        const timer = setTimeout(() => {
            api.get('/api/users/username-availability', { params: { username }, signal: controller.signal })
                .then(({ data }) => setResult({
                    name: username,
                    status: data.available ? 'available' : 'unavailable',
                    message: data.message || '',
                }))
                .catch(() => {
                    // 확인 요청이 실패해도 제출은 막지 않고 안내만 생략
                    if (!controller.signal.aborted) setResult({ name: username, status: 'unknown', message: '' })
                })
        }, DEBOUNCE_MS)
        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [username, shouldCheck])

    if (!shouldCheck) return IDLE
    return result.name === username ? result : CHECKING
}
