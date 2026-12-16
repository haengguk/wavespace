import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mail } from 'lucide-react'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import MailWaitStatus from '../components/auth/MailWaitStatus'
import useVerificationMailWait, { MAIL_RATE_LIMITED_TEXT, retryAfterSeconds } from '../components/auth/verificationMailWait'
import { Button, ErrorNotice, PasswordInput, SOFT_FIELD_CLASS } from '../components/ui'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import { postAuthMessage, subscribeAuthMessages } from '../utils/authChannel'
import { afterLoginPath } from '../utils/authRedirect'
import { EMAIL_HINT, validateEmail } from '../utils/emailRules'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'

const FIELD = `mt-2 h-11 ${SOFT_FIELD_CLASS}`
const WRONG_PASSWORD = 400
const SAME_EMAIL = 409
const WAIT_STATUS_ID = 'pending-mail-wait'

const failureMessage = (error, action) => error.response?.data?.message
    || (isRateLimited(error) ? rateLimitMessage(error, action) : `${action}하지 못했습니다. 잠시 후 다시 시도해 주세요.`)

// 비밀번호로 가입한 계정이 이메일 인증을 마칠 때까지 머무는 화면.
// 저절로 움직이는 화면을 피하려 주기적으로 묻지 않고, 다른 탭의 인증 알림·창 복귀·확인 버튼으로만 상태를 다시 읽음
export default function VerifyEmailPendingPage() {
    useDocumentTitle('이메일 인증')
    useNoIndex()
    const { user, reloadUser } = useAuth()
    const toast = useToast()
    const navigate = useNavigate()
    const email = user?.email
    // 비밀번호가 없는 계정은 확인할 비밀번호가 없음. 필드가 없으면 비밀번호를 가진 것으로 봄
    const needsPassword = user?.hasPassword !== false

    const [sending, setSending] = useState(false)
    const [resendError, setResendError] = useState('')
    const [editing, setEditing] = useState(!email)
    const [newEmail, setNewEmail] = useState('')
    const [password, setPassword] = useState('')
    const [formError, setFormError] = useState('')
    const [saving, setSaving] = useState(false)
    const [checking, setChecking] = useState(false)
    const [checkNotice, setCheckNotice] = useState('')
    // 429의 Retry-After로 걸린 대기인지. 대기가 끝나면 안내도 함께 사라짐
    const [limited, setLimited] = useState(false)
    const mailWait = useVerificationMailWait()
    const waiting = mailWait.remaining > 0
    const limitNotice = limited && waiting ? MAIL_RATE_LIMITED_TEXT : ''
    // 발송 한도는 처음부터 늘어놓지 않고 다시 보낸 뒤 기다리는 동안만 보조 안내로
    const limitHint = waiting && !limitNotice
        ? <p className="mt-1 text-sm text-mb-text-2">인증 메일은 주소마다 한 시간에 세 번까지 보낼 수 있습니다.</p>
        : null
    const wasPending = useRef(Boolean(user?.emailVerificationPending))
    const reloading = useRef(false)

    // 인증을 마치면 온보딩(또는 홈)으로. 처음부터 인증된 계정이 주소로 들어온 경우에는 알림 없이 이동
    useEffect(() => {
        if (!user || user.emailVerificationPending) return
        if (wasPending.current) toast('이메일 인증을 마쳤습니다.')
        navigate(afterLoginPath(user), { replace: true })
    }, [user, navigate, toast])

    const reload = useCallback(async () => {
        if (reloading.current) return null
        reloading.current = true
        try {
            return await reloadUser()
        } finally {
            reloading.current = false
        }
    }, [reloadUser])

    // 같은 브라우저의 다른 탭에서 인증하면 이 탭이 이어받는다고 답해, 그 탭은 시작 단추 대신 이 창으로 돌아오라고 안내
    useEffect(() => subscribeAuthMessages((type) => {
        if (type === 'email-verified') postAuthMessage('email-verified-seen')
    }), [])

    // 다른 기기에서 인증하고 이 창으로 돌아온 경우
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === 'visible') reload().catch(() => {})
        }
        document.addEventListener('visibilitychange', onVisible)
        window.addEventListener('focus', onVisible)
        return () => {
            document.removeEventListener('visibilitychange', onVisible)
            window.removeEventListener('focus', onVisible)
        }
    }, [reload])

    const check = async () => {
        setChecking(true)
        setCheckNotice('')
        try {
            const result = await reload()
            if (result?.emailVerificationPending) {
                setCheckNotice('아직 인증되지 않았습니다. 메일의 버튼을 눌렀는지 확인해 주세요.')
            }
        } catch (error) {
            logError('이메일 인증 상태를 확인하지 못했습니다.', error)
            setCheckNotice('상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setChecking(false)
        }
    }

    // 메일을 보낸 뒤에는 받을 시간을 두고, 연타로 주소당 한도(1시간 3회)를 다 쓰지 않도록 대기
    const mailSent = () => {
        setLimited(false)
        mailWait.start()
    }

    // 429에 Retry-After가 있으면 그만큼 보내기를 막고 남은 시간으로 안내. 헤더가 없으면 서버 문구
    const mailFailure = (error, action) => {
        const seconds = isRateLimited(error) ? retryAfterSeconds(error) : 0
        if (!seconds) return failureMessage(error, action)
        setLimited(true)
        mailWait.start(seconds)
        return ''
    }

    const resend = async () => {
        if (waiting) return
        setSending(true)
        setResendError('')
        try {
            await api.post('/api/users/me/email/verification')
            mailSent()
            toast('인증 메일을 다시 보냈습니다.')
        } catch (error) {
            logError('인증 메일을 다시 보내지 못했습니다.', error)
            // 다른 탭에서 이미 인증한 경우 서버는 409. 상태를 다시 읽으면 다음 화면으로 넘어감
            if (error.response?.status === SAME_EMAIL) {
                reload().catch(() => {})
                return
            }
            setResendError(mailFailure(error, '인증 메일 요청'))
        } finally {
            setSending(false)
        }
    }

    const closeForm = () => {
        setEditing(false)
        setNewEmail('')
        setPassword('')
        setFormError('')
    }

    const submit = async (event) => {
        event.preventDefault()
        if (waiting) return
        const emailError = validateEmail(newEmail)
        if (emailError) {
            setFormError(emailError)
            document.getElementById('pending-email-input')?.focus()
            return
        }
        if (needsPassword && !password) {
            setFormError('현재 비밀번호를 입력해 주세요.')
            document.getElementById('pending-email-password')?.focus()
            return
        }

        setSaving(true)
        setFormError('')
        const address = newEmail.trim()
        try {
            await api.put('/api/users/me/email', {
                email: address,
                currentPassword: needsPassword ? password : undefined,
            })
            // 미인증 주소는 바로 바뀌므로 서버 값으로 화면의 주소를 맞춤
            await reload().catch(() => {})
            closeForm()
            setResendError('')
            mailSent()
            toast(`${address} 주소로 인증 메일을 보냈습니다.`)
        } catch (error) {
            logError('이메일을 바꾸지 못했습니다.', error)
            setFormError(mailFailure(error, email ? '이메일 변경' : '이메일 등록'))
            const status = error.response?.status
            if (status === WRONG_PASSWORD && needsPassword && password) {
                document.getElementById('pending-email-password')?.focus()
            } else if (status === SAME_EMAIL) {
                document.getElementById('pending-email-input')?.focus()
            }
        } finally {
            setSaving(false)
        }
    }

    if (!user?.emailVerificationPending) return null

    const form = (
        <form onSubmit={submit} className="mt-5" noValidate>
            <label htmlFor="pending-email-input" className="block text-title font-semibold">
                {email ? '새 이메일' : '이메일'}
            </label>
            <input
                id="pending-email-input"
                type="email"
                inputMode="email"
                autoFocus
                value={newEmail}
                onChange={(event) => setNewEmail(event.target.value)}
                className={FIELD}
                autoComplete="email"
                aria-describedby="pending-email-hint"
            />
            <p id="pending-email-hint" className="mt-1 text-sm text-mb-text-2">{EMAIL_HINT} 인증 메일을 보내 드립니다.</p>

            {needsPassword && (
                <>
                    <label htmlFor="pending-email-password" className="mt-3 block text-title font-semibold">현재 비밀번호</label>
                    <PasswordInput
                        soft
                        id="pending-email-password"
                        className="mt-2"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                    />
                </>
            )}

            <ErrorNotice className="mt-3">{formError || limitNotice}</ErrorNotice>
            <div className="mt-4 flex justify-end gap-2">
                {email && <Button variant="secondary" onClick={closeForm} disabled={saving}>취소</Button>}
                <Button
                    type="submit"
                    loading={saving}
                    disabled={waiting}
                    aria-describedby={waiting ? WAIT_STATUS_ID : undefined}
                    className={email ? '' : 'w-full'}
                >
                    {email ? '이 주소로 보내기' : '인증 메일 받기'}
                </Button>
            </div>
            <MailWaitStatus id={WAIT_STATUS_ID} remaining={mailWait.remaining} total={mailWait.total} />
            {limitHint}
        </form>
    )

    return (
        <AuthCard icon={Mail} title={email ? '메일함을 확인해 주세요' : '이메일을 등록해 주세요'}>
            {email ? (
                <>
                    <p className="mt-3 text-body leading-relaxed text-mb-text-2">
                        <strong className="font-semibold text-mb-text [overflow-wrap:anywhere]">{email}</strong> 주소로
                        인증 메일을 보냈습니다. 메일의 &lsquo;이메일 인증하기&rsquo; 버튼을 누르면 가입이 완료됩니다.
                    </p>
                    <p className="mt-2 text-sm leading-relaxed text-mb-text-2">
                        메일이 보이지 않으면 스팸함도 확인해 주세요. 가장 최근에 받은 링크만 24시간 동안 사용할 수 있습니다.
                    </p>
                    {editing ? form : (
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
                            <ErrorNotice className="mt-3">{resendError || limitNotice}</ErrorNotice>
                            <MailWaitStatus id={WAIT_STATUS_ID} remaining={mailWait.remaining} total={mailWait.total} />
                            {limitHint}
                            <Button variant="secondary" onClick={() => setEditing(true)} className="mt-3 w-full">
                                이메일 주소 바꾸기
                            </Button>
                        </>
                    )}
                </>
            ) : (
                <>
                    <p className="mt-3 text-body leading-relaxed text-mb-text-2">
                        비밀번호를 잊었을 때 계정을 찾을 수 있도록 이메일을 인증해야 서비스를 이용할 수 있습니다.
                    </p>
                    {form}
                </>
            )}

            <div className="mt-6 border-t border-mb-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <p className="text-sm text-mb-text-2">다른 기기에서 인증했다면</p>
                    <Button variant="ghost" size="sm" loading={checking} onClick={check} className="-mr-3">확인하기</Button>
                </div>
                <p role="status" className="text-sm text-mb-text-2">{checkNotice}</p>
            </div>
        </AuthCard>
    )
}
