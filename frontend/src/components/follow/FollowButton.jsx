import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { logError } from '../../utils/logError'
import { loginMessage, loginPromptState } from '../../utils/loginPrompt'
import Button from '../ui/Button'

const FOLLOW_ERROR = '팔로우하지 못했습니다. 잠시 후 다시 시도해 주세요.'
const UNFOLLOW_ERROR = '팔로우를 취소하지 못했습니다. 잠시 후 다시 시도해 주세요.'
const NOT_FOUND = '탈퇴했거나 존재하지 않는 사용자입니다.'

// emphasis "primary"는 영역의 주 동작, "quiet"는 목록 행 같은 반복 배치, "head"는 프로필의 색 머리 안,
// "line"은 커뮤니티 글 상세(팔로우는 검정, 팔로잉은 흰 바탕 + 1px 선).
// onChange는 낙관적 갱신과 되돌림 때마다 바뀐 값을 알린다.
// avatarPath는 비로그인이 눌렀을 때 로그인 화면에 보일 회원 사진. 없으면 이름 머리글자
// 보이는 글자(팔로우·팔로잉)를 이름 앞에 두어 음성 입력으로도 같은 말로 누름(WCAG 2.5.3).
// 포커스·hover에도 글자를 바꾸지 않음. 바꾸면 보이는 글자가 이름에서 빠지는 Label in Name 위반.
// 이름이 상태를 알리므로 aria-pressed는 쓰지 않음. 미리듣기 단추와 같은 방식, 상태 이중 낭독 방지
export default function FollowButton({ userId, username, avatarPath = null, followed = false, onChange, emphasis = 'primary', size = 'md', className = '', ...rest }) {
    const { user } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    const toast = useToast()
    const busyRef = useRef(false)
    const [current, setCurrent] = useState(followed)
    const [syncedProp, setSyncedProp] = useState(followed)

    // 부모가 값을 바꾸면(목록 새로고침 등) 화면 값을 그쪽에 맞춤
    if (followed !== syncedProp) {
        setSyncedProp(followed)
        setCurrent(followed)
    }

    if (user?.username === username) return null

    const handleClick = async () => {
        if (!user) {
            navigate('/login', { state: loginPromptState(location, { member: { username, avatarPath } }, loginMessage.follow(username)) })
            return
        }
        if (busyRef.current) return
        busyRef.current = true
        const next = !current
        setCurrent(next)
        onChange?.(next)
        try {
            if (next) await api.put(`/api/users/${userId}/follow`)
            else await api.delete(`/api/users/${userId}/follow`)
        } catch (error) {
            logError('팔로우를 바꾸지 못했습니다.', error)
            setCurrent(!next)
            onChange?.(!next)
            toast(error.response?.status === 404 ? NOT_FOUND : next ? FOLLOW_ERROR : UNFOLLOW_ERROR, { tone: 'error' })
        } finally {
            busyRef.current = false
        }
    }

    let variant = 'primary'
    if (emphasis === 'head') {
        variant = current ? 'coverLine' : 'cover'
    } else if (current) {
        variant = emphasis === 'quiet' ? 'ghost' : emphasis === 'line' ? 'outline' : 'secondary'
    } else if (emphasis === 'quiet') {
        variant = 'secondary'
    }

    const label = current ? '팔로잉' : '팔로우'

    return (
        <Button
            variant={variant}
            size={size}
            aria-label={`${label}, ${username}`}
            onClick={handleClick}
            className={`min-w-[96px] ${className}`}
            {...rest}
        >
            {label}
        </Button>
    )
}
