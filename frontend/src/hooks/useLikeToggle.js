import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import { logError } from '../utils/logError'

// 낙관적으로 먼저 뒤집고, 실패하면 이전 값으로 되돌림. 응답 전 연타는 무시.
// 공개 화면(리뷰 탐색)에서도 쓰여 로그인 전이면 로그인 뒤 이 화면으로 복귀
export default function useLikeToggle(url, liked, likeCount, failMessage) {
    const [state, setState] = useState({ liked: Boolean(liked), count: likeCount || 0 })
    const pendingRef = useRef(false)
    const toast = useToast()
    const { user } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()

    const toggle = async () => {
        if (!user) {
            navigate('/login', { state: { from: location } })
            return
        }
        if (pendingRef.current) return
        pendingRef.current = true
        const previous = state
        setState({ liked: !previous.liked, count: Math.max(previous.count + (previous.liked ? -1 : 1), 0) })
        try {
            await api.post(url)
        } catch (error) {
            logError(failMessage, error)
            setState(previous)
            toast(failMessage)
        } finally {
            pendingRef.current = false
        }
    }
    return [state, toggle]
}
