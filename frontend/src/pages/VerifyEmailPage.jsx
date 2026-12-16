import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import MailWaitStatus from '../components/auth/MailWaitStatus'
import useVerificationMailWait, { MAIL_RATE_LIMITED_TEXT, retryAfterSeconds } from '../components/auth/verificationMailWait'
import { Button, ErrorNotice } from '../components/ui'
import { useAuth } from '../context/authState'
import { announceEmailVerified } from '../utils/authChannel'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import useUrlToken from '../hooks/useUrlToken'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'

const EMAIL_TAKEN = 409
const WAIT_STATUS_ID = 'verify-mail-wait'
const SERVER_ERROR = 500
const TOO_MANY_REQUESTS = 429

// 응답이 없거나 5xx·429면 같은 링크로 다시 시도할 수 있음. 그 밖의 4xx는 만료·사용된 링크
const isRetryable = (error) => {
    const code = error.response?.status
    return !code || code >= SERVER_ERROR || code === TOO_MANY_REQUESTS
}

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
    const [retrying, setRetrying] = useState(false)
    // 다시 시도가 실패한 횟수. 같은 화면에 머물러도 실패할 때마다 안내를 새로 읽히도록 키로 사용
    const [failedRetries, setFailedRetries] = useState(0)
    // 429의 Retry-After로 걸린 대기인지. 대기가 끝나면 안내도 함께 사라짐
    const [limited, setLimited] = useState(false)
    const mailWait = useVerificationMailWait()
    const waiting = mailWait.remaining > 0

    const verify = useCallback(() => api.post('/api/auth/email/verify', { token })
        .then(async () => {
            // 이 탭과 인증 대기 화면을 띄워 둔 다른 탭이 바로 다음 화면으로 넘어가도록 알림
            updateUser({ emailVerified: true, emailVerificationPending: false })
            setStatus(await announceEmailVerified() ? 'handedOver' : 'success')
        })
        .catch((error) => {
            logError('이메일 인증에 실패했습니다.', error)
            if (error.response?.status === EMAIL_TAKEN) setStatus('taken')
            else if (isRetryable(error)) setStatus('error')
            else setStatus('invalid')
        }), [token, updateUser])

    useEffect(() => {
        if (!token || started.current) return
        started.current = true
        verify()
    }, [token, verify])

    // 실패 화면에 머문 채 단추에서 진행을 보여 줌. 화면이 통째로 바뀌며 초점을 잃지 않도록 방지
    const retry = async () => {
        setRetrying(true)
        await verify()
        setFailedRetries((count) => count + 1)
        setRetrying(false)
    }

    const resend = async () => {
        if (waiting) return
        setSending(true)
        setResendError('')
        try {
            await api.post('/api/users/me/email/verification')
            setLimited(false)
            mailWait.start()
            toast('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')
        } catch (error) {
            logError('인증 메일을 다시 보내지 못했습니다.', error)
            // 429에 Retry-After가 있으면 그만큼 보내기를 막고 남은 시간으로 안내. 헤더가 없으면 서버 문구
            const seconds = isRateLimited(error) ? retryAfterSeconds(error) : 0
            if (seconds) {
                setLimited(true)
                mailWait.start(seconds)
                return
            }
            setResendError(error.response?.data?.message || (isRateLimited(error)
                ? rateLimitMessage(error, '인증 메일 요청')
                : '인증 메일을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'))
        } finally {
            setSending(false)
        }
    }

    // 로그인한 사람만 서버에서 다시 보낼 수 있음. 아니면 로그인 뒤 프로필 안내 띠에서 이어 감
    const resendAction = user ? (
        <>
            <Button
                loading={sending}
                disabled={waiting}
                onClick={resend}
                aria-describedby={waiting ? WAIT_STATUS_ID : undefined}
                className="mt-5 w-full"
            >
                인증 메일 다시 보내기
            </Button>
            <ErrorNotice className="mt-3">{resendError || (limited && waiting ? MAIL_RATE_LIMITED_TEXT : '')}</ErrorNotice>
            <MailWaitStatus id={WAIT_STATUS_ID} remaining={mailWait.remaining} total={mailWait.total} />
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

    // 가입하던 탭이 스스로 다음 화면으로 넘어갔으므로 여기서도 시작하면 온보딩이 두 번 열림
    if (status === 'handedOver') {
        return (
            <AuthCard title="이메일 인증을 마쳤습니다">
                <p role="status" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    가입하던 창으로 돌아가 이어서 시작해 주세요. 이 창은 닫아도 됩니다.
                </p>
            </AuthCard>
        )
    }

    if (status === 'success') {
        const signingUp = user?.onboardingCompleted === false
        return (
            <AuthCard title="이메일 인증을 마쳤습니다">
                <p role="status" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    이제 비밀번호를 잊었을 때 이 이메일로 아이디와 재설정 링크를 받을 수 있습니다.
                    {(!user || signingUp) && ' Wavespace를 쓰던 창이 열려 있으면 그 창으로 돌아가 주세요.'}
                </p>
                {user ? (
                    signingUp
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
                <p key={failedRetries} role="alert" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    {failedRetries ? '다시 시도했지만 서버에 연결하지 못했습니다.' : '서버에 연결하지 못했습니다.'}
                    {' '}잠시 후 다시 시도해 주세요.
                </p>
                <Button loading={retrying} onClick={retry} className="mt-5 w-full">
                    {retrying ? '다시 시도하는 중' : '다시 시도'}
                </Button>
                <Button to="/" variant="secondary" className="mt-2 w-full">홈으로</Button>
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
