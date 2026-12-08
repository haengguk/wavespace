import { useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import { Button, ErrorNotice } from '../components/ui'
import { useAuth } from '../context/authState'
import { postAuthMessage } from '../utils/authChannel'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import useUrlToken from '../hooks/useUrlToken'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'

const EMAIL_TAKEN = 409

// 인증 링크를 열면 곧바로 확인. 링크는 한 번만 쓸 수 있어 개발 모드 이중 실행에서도 요청은 한 번만 보냄
export default function VerifyEmailPage() {
    useDocumentTitle('이메일 인증')
    useNoIndex()
    const token = useUrlToken()
    const { user, updateUser } = useAuth()
    const toast = useToast()
    const started = useRef(false)
    const [status, setStatus] = useState(token ? 'verifying' : 'invalid')
    const [sending, setSending] = useState(false)
    const [resendError, setResendError] = useState('')

    useEffect(() => {
        if (!token || started.current) return
        started.current = true
        api.post('/api/auth/email/verify', { token })
            .then(() => {
                // 이 탭과 인증 대기 화면을 띄워 둔 다른 탭이 바로 다음 화면으로 넘어가도록 알림
                updateUser({ emailVerified: true, emailVerificationPending: false })
                postAuthMessage('email-verified')
                setStatus('success')
            })
            .catch((error) => {
                logError('이메일 인증에 실패했습니다.', error)
                const code = error.response?.status
                if (code === EMAIL_TAKEN) setStatus('taken')
                else if (code === 400) setStatus('invalid')
                else setStatus('error')
            })
    }, [token, updateUser])

    const resend = async () => {
        setSending(true)
        setResendError('')
        try {
            await api.post('/api/users/me/email/verification')
            toast('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')
        } catch (error) {
            logError('인증 메일을 다시 보내지 못했습니다.', error)
            setResendError(isRateLimited(error)
                ? rateLimitMessage(error, '인증 메일 요청')
                : error.response?.data?.message || '인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setSending(false)
        }
    }

    // 로그인한 사람만 서버에서 다시 보낼 수 있음. 아니면 로그인 뒤 프로필 안내 띠에서 이어 감
    const resendAction = user ? (
        <>
            <Button loading={sending} onClick={resend} className="mt-5 w-full">인증 메일 다시 보내기</Button>
            <ErrorNotice className="mt-3">{resendError}</ErrorNotice>
        </>
    ) : (
        <>
            <p className="mt-3 text-body leading-relaxed text-mb-text-2">로그인하면 프로필 화면에서 인증 메일을 다시 받을 수 있습니다.</p>
            <Button to="/login" state={{ from: { pathname: '/profile' } }} className="mt-5 w-full">로그인하기</Button>
        </>
    )

    if (status === 'verifying') {
        return (
            <AuthCard title="이메일을 확인하고 있습니다">
                <p role="status" className="mt-3 text-body text-mb-text-2">잠시만 기다려 주세요.</p>
            </AuthCard>
        )
    }

    if (status === 'success') {
        return (
            <AuthCard title="이메일 인증을 마쳤습니다">
                <p role="status" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    이제 비밀번호를 잊었을 때 이 이메일로 아이디와 재설정 링크를 받을 수 있습니다.
                </p>
                {user ? (
                    user.onboardingCompleted === false
                        ? <Button to="/welcome/1" className="mt-5 w-full">시작하기</Button>
                        : <Button to="/" className="mt-5 w-full">홈으로</Button>
                ) : (
                    <Button to="/login" className="mt-5 w-full">로그인하기</Button>
                )}
            </AuthCard>
        )
    }

    if (status === 'taken') {
        return (
            <AuthCard title="이미 다른 계정에서 쓰는 이메일입니다">
                <p role="alert" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    이 주소는 다른 계정에서 먼저 인증되었습니다. 다른 이메일로 변경해 다시 인증해 주세요.
                </p>
                <Button to="/profile/edit" state={{ focus: 'email' }} className="mt-5 w-full">
                    {user ? '이메일 바꾸기' : '로그인하고 이메일 바꾸기'}
                </Button>
            </AuthCard>
        )
    }

    if (status === 'error') {
        return (
            <AuthCard title="인증하지 못했습니다">
                <p role="alert" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    서버에 연결하지 못했습니다. 잠시 뒤에 이 링크를 다시 열어 주세요.
                </p>
                <Button to="/" variant="secondary" className="mt-5 w-full">홈으로</Button>
            </AuthCard>
        )
    }

    return (
        <AuthCard title="인증 링크를 사용할 수 없습니다">
            <p role="alert" className="mt-3 text-body leading-relaxed text-mb-text-2">
                링크가 만료되었거나 이미 사용되었습니다. 인증 링크는 메일을 받고 24시간 동안 한 번만 사용할 수 있습니다.
            </p>
            {resendAction}
        </AuthCard>
    )
}
