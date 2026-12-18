import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import AuthCard from '../components/auth/AuthCard'
import { useAuth } from '../context/authState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import { afterLoginPath, afterLoginState } from '../utils/authRedirect'
import { safeNextPath } from '../utils/socialLogin'

// 소셜 로그인을 마치고 돌아오는 곳. 서버가 심은 리프레시 쿠키로 앱 시작 때의 세션 복구가 로그인 상태를 만들어 주므로
// 여기서는 그 결과만 기다림(갱신 요청을 한 번 더 보내면 리프레시 토큰이 회전하며 서로 어긋남). 토큰은 주소에 실리지 않음
export default function AuthCallbackPage() {
    useDocumentTitle('로그인 중')
    useNoIndex()
    const { user, status } = useAuth()
    const [searchParams] = useSearchParams()
    const navigate = useNavigate()
    const next = safeNextPath(searchParams.get('next'))

    useEffect(() => {
        if (status === 'authenticated') {
            // 이메일 인증 대기·온보딩 미완료 계정은 로그인 직후에만 그 화면으로 보냄
            const path = afterLoginPath(user, next)
            navigate(path, { replace: true, state: afterLoginState(path, next) })
        } else if (status === 'anonymous') {
            navigate('/login?oauthError=failed', { replace: true })
        }
    }, [status, user, next, navigate])

    return (
        <AuthCard title="로그인하고 있습니다">
            <p role="status" className="mt-3 text-body text-mb-text-2">
                {status === 'offline' ? '서버에 연결하지 못했습니다. 연결되면 자동으로 이어서 로그인합니다.' : '잠시만 기다려 주세요.'}
            </p>
        </AuthCard>
    )
}
