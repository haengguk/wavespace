import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/authState'

// 비로그인 사용자는 로그인 뒤 글쓰기 화면으로 돌아오도록 보낸다.
export default function useGoWrite() {
    const { user } = useAuth()
    const navigate = useNavigate()

    return () => {
        if (!user) {
            navigate('/login', { state: { from: { pathname: '/board/write' } } })
            return
        }
        navigate('/board/write')
    }
}
