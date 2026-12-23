import { useState } from 'react'
import { Check } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { EMAIL_HINT, validateEmail } from '../../utils/emailRules'
import { logError } from '../../utils/logError'
import { isRateLimited, rateLimitMessage } from '../../utils/rateLimit'
import { isReauthRequired } from '../../utils/reauth'
import { isOperator } from '../../utils/userName'
import MailWaitStatus from '../auth/MailWaitStatus'
import useVerificationMailWait, { MAIL_RATE_LIMITED_TEXT, retryAfterSeconds } from '../auth/verificationMailWait'
import { Button, ErrorNotice, PasswordInput, SOFT_FIELD_CLASS } from '../ui'
import ReauthBlock from './ReauthBlock'
import SettingsSection from './SettingsSection'

const FIELD = `h-11 ${SOFT_FIELD_CLASS}`
const LABEL = 'mb-1.5 block text-sm font-semibold text-mb-text-2'
const WAIT_STATUS_ID = 'profile-email-mail-wait'

const failureMessage = (error, action) => {
    if (isRateLimited(error)) return rateLimitMessage(error, action)
    return error.response?.data?.message || `${action}하지 못했습니다. 잠시 후 다시 시도해 주세요.`
}

// 이메일 표시·변경·인증 메일 다시 보내기. 인증된 이메일을 바꾸면 새 주소가 인증될 때까지 기존 주소가 유지됨.
// reauth가 있으면 비밀번호 없는 계정이라 현재 비밀번호 대신 소셜 본인 확인
export default function EmailSettings({ email, verified, onChanged, reauth = null }) {
    const { user } = useAuth()
    const toast = useToast()
    // 필드가 없으면 비밀번호를 가진 것으로 봄
    const needsPassword = !reauth && user?.hasPassword !== false
    const locked = Boolean(reauth) && !reauth.confirmed

    // 본인 확인을 마치고 돌아오면 입력 칸을 다시 열어 둠
    const [editing, setEditing] = useState(Boolean(reauth?.returned))
    // 돌아온 직후 한 번만 확인 블록으로 초점 이동
    const [returnFocus, setReturnFocus] = useState(Boolean(reauth?.returned))
    const [newEmail, setNewEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)
    const [sending, setSending] = useState(false)
    const [pendingEmail, setPendingEmail] = useState('')
    // 429의 Retry-After로 걸린 대기인지. 대기가 끝나면 안내도 함께 사라짐
    const [limited, setLimited] = useState(false)
    // 인증 안내 띠·인증 대기 화면과 같은 탭 단위 대기를 공유
    const mailWait = useVerificationMailWait()
    const waiting = mailWait.remaining > 0
    const limitNotice = limited && waiting ? MAIL_RATE_LIMITED_TEXT : ''

    const close = () => {
        setEditing(false)
        setReturnFocus(false)
        setNewEmail('')
        setPassword('')
        setError('')
    }

    const mailSent = () => {
        setLimited(false)
        mailWait.start()
    }

    // 429에 Retry-After가 있으면 그만큼 보내기를 막고 남은 시간으로 안내. 헤더가 없으면 서버 문구
    const mailFailure = (err, action) => {
        const seconds = isRateLimited(err) ? retryAfterSeconds(err) : 0
        if (!seconds) return failureMessage(err, action)
        setLimited(true)
        mailWait.start(seconds)
        return ''
    }

    const resend = async () => {
        if (waiting) return
        setSending(true)
        try {
            await api.post('/api/users/me/email/verification')
            mailSent()
            toast('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')
        } catch (err) {
            logError('인증 메일을 다시 보내지 못했습니다.', err)
            toast(mailFailure(err, '인증 메일 요청') || MAIL_RATE_LIMITED_TEXT, { tone: 'error' })
        } finally {
            setSending(false)
        }
    }

    const submit = async (event) => {
        event.preventDefault()
        if (waiting) return
        const emailError = validateEmail(newEmail)
        if (emailError) {
            setError(emailError)
            document.getElementById('profile-email-input')?.focus()
            return
        }
        if (needsPassword && !password) {
            setError('현재 비밀번호를 입력해 주세요.')
            document.getElementById('profile-email-password')?.focus()
            return
        }
        if (locked) {
            reauth.onRequired()
            return
        }

        setSaving(true)
        setError('')
        try {
            const address = newEmail.trim()
            await api.put('/api/users/me/email', {
                email: address,
                currentPassword: needsPassword ? password : undefined,
            })
            // 인증된 주소는 새 주소가 인증될 때까지 그대로이고, 미인증 주소는 바로 바뀌므로 서버 값을 다시 읽음
            setPendingEmail(verified ? address : '')
            mailSent()
            reauth?.onConsumed()
            close()
            onChanged?.()
            toast('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')
        } catch (err) {
            logError('이메일을 바꾸지 못했습니다.', err)
            if (reauth && isReauthRequired(err)) {
                setError('')
                reauth.onRequired()
                return
            }
            setError(mailFailure(err, email ? '이메일 변경' : '이메일 등록'))
        } finally {
            setSaving(false)
        }
    }

    return (
        <SettingsSection
            id="settings-email"
            title="이메일"
            description={`${isOperator(user) ? '관리자는 이메일로 비밀번호를 다시 설정할 수 없습니다.' : '인증된 이메일로 아이디를 찾거나 비밀번호를 다시 설정할 수 있습니다.'} 이메일은 다른 회원에게 보이지 않습니다.`}
        >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {email ? (
                    <>
                        <p className="min-w-0 text-title font-semibold text-mb-text [overflow-wrap:anywhere]">{email}</p>
                        {verified ? (
                            <span className="inline-flex items-center gap-1 text-sm font-semibold text-mb-accent-text">
                                <Check className="h-4 w-4" aria-hidden="true" />인증됨
                            </span>
                        ) : (
                            <span className="text-sm font-semibold text-mb-danger">인증 전</span>
                        )}
                    </>
                ) : (
                    <p className="text-body text-mb-text-2">등록된 이메일이 없습니다.</p>
                )}
            </div>

            {pendingEmail && (
                <p role="status" className="mt-2 text-sm leading-relaxed text-mb-text-2">
                    <strong className="font-semibold text-mb-text [overflow-wrap:anywhere]">{pendingEmail}</strong> 주소로
                    인증 메일을 보냈습니다. 그 주소를 인증하기 전까지는 현재 이메일이 그대로 유지됩니다.
                </p>
            )}

            {editing ? (
                <form onSubmit={submit} className="mt-4" noValidate>
                    {reauth && (
                        <div className="mb-4">
                            <ReauthBlock
                                section="email"
                                linked={reauth.linked}
                                confirmed={reauth.confirmed}
                                error={reauth.error}
                                action={email ? '바꾸기' : '등록하기'}
                                focusOnMount={returnFocus}
                            />
                        </div>
                    )}
                    <label htmlFor="profile-email-input" className={`${LABEL} ${locked ? 'opacity-50' : ''}`}>
                        {email ? '새 이메일' : '이메일'}
                    </label>
                    <input
                        id="profile-email-input"
                        type="email"
                        inputMode="email"
                        disabled={locked}
                        autoFocus={!locked && !returnFocus}
                        value={newEmail}
                        onChange={(event) => setNewEmail(event.target.value)}
                        className={`${FIELD} disabled:cursor-not-allowed disabled:opacity-50`}
                        autoComplete="email"
                        aria-describedby="profile-email-hint"
                    />
                    <p id="profile-email-hint" className="mt-1.5 text-sm text-mb-text-2">{EMAIL_HINT} 인증 메일을 보내 드립니다.</p>

                    {needsPassword && (
                        <>
                            <label htmlFor="profile-email-password" className={`mt-4 ${LABEL}`}>현재 비밀번호</label>
                            <PasswordInput
                                id="profile-email-password"
                                soft
                                revealLabel="이메일 변경용 비밀번호 보기"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                autoComplete="current-password"
                            />
                        </>
                    )}

                    <ErrorNotice className="mt-3">{error || limitNotice}</ErrorNotice>
                    <div className="mt-4 flex justify-end gap-2">
                        <Button variant="secondary" size="sm" className="px-4" onClick={close} disabled={saving}>취소</Button>
                        <Button
                            type="submit"
                            size="sm"
                            className="px-4"
                            loading={saving}
                            disabled={locked || waiting}
                            aria-describedby={waiting ? WAIT_STATUS_ID : undefined}
                        >
                            {saving ? '보내는 중' : '인증 메일 보내기'}
                        </Button>
                    </div>
                    <MailWaitStatus id={WAIT_STATUS_ID} remaining={mailWait.remaining} total={mailWait.total} />
                </form>
            ) : (
                <>
                    <div className="mt-4 flex flex-wrap gap-2">
                        <Button id="profile-email-edit" variant="secondary" size="sm" className="px-4" onClick={() => setEditing(true)}>
                            {email ? '이메일 변경' : '이메일 등록'}
                        </Button>
                        {email && !verified && (
                            <Button
                                variant="secondary"
                                size="sm"
                                className="px-4"
                                loading={sending}
                                disabled={waiting}
                                onClick={resend}
                                aria-describedby={waiting ? WAIT_STATUS_ID : undefined}
                            >
                                인증 메일 다시 보내기
                            </Button>
                        )}
                    </div>
                    {email && !verified && (
                        <MailWaitStatus id={WAIT_STATUS_ID} remaining={mailWait.remaining} total={mailWait.total} />
                    )}
                </>
            )}
        </SettingsSection>
    )
}
