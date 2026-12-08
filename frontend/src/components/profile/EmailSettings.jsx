import { useState } from 'react'
import { Check } from 'lucide-react'
import api from '../../api/axios'
import { useAuth } from '../../context/authState'
import { useToast } from '../../context/toastState'
import { EMAIL_HINT, validateEmail } from '../../utils/emailRules'
import { logError } from '../../utils/logError'
import { isRateLimited, rateLimitMessage } from '../../utils/rateLimit'
import { isReauthRequired } from '../../utils/reauth'
import { Button, Card, ErrorNotice, FIELD_CLASS } from '../ui'
import ReauthBlock from './ReauthBlock'

const FIELD = `mt-2 h-11 ${FIELD_CLASS}`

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

    const close = () => {
        setEditing(false)
        setReturnFocus(false)
        setNewEmail('')
        setPassword('')
        setError('')
    }

    const resend = async () => {
        setSending(true)
        try {
            await api.post('/api/users/me/email/verification')
            toast('인증 메일을 보냈습니다. 메일함을 확인해 주세요.')
        } catch (err) {
            logError('인증 메일을 다시 보내지 못했습니다.', err)
            toast(failureMessage(err, '인증 메일 요청'))
        } finally {
            setSending(false)
        }
    }

    const submit = async (event) => {
        event.preventDefault()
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
            setError(failureMessage(err, '이메일 변경'))
        } finally {
            setSaving(false)
        }
    }

    return (
        <Card className="p-5">
            <h2 className="text-xl font-semibold">이메일</h2>
            <p className="mt-2 text-sm leading-relaxed text-mb-text-2">
                인증된 이메일로 아이디와 비밀번호를 찾을 수 있습니다. 이메일은 다른 이용자에게 보이지 않습니다.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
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
                    {pendingEmail}로 인증 메일을 보냈습니다. 그 주소를 인증하기 전까지는 현재 이메일이 그대로 유지됩니다.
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
                    <label htmlFor="profile-email-input" className={`block text-title font-semibold ${locked ? 'opacity-50' : ''}`}>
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
                    <p id="profile-email-hint" className="mt-1 text-sm text-mb-text-2">{EMAIL_HINT} 인증 메일을 보내 드립니다.</p>

                    {needsPassword && (
                        <>
                            <label htmlFor="profile-email-password" className="mt-3 block text-title font-semibold">현재 비밀번호</label>
                            <input
                                id="profile-email-password"
                                type="password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                className={FIELD}
                                autoComplete="current-password"
                            />
                        </>
                    )}

                    <ErrorNotice className="mt-3">{error}</ErrorNotice>
                    <div className="mt-4 flex justify-end gap-2">
                        <Button variant="secondary" onClick={close} disabled={saving}>취소</Button>
                        <Button type="submit" loading={saving} disabled={locked}>{saving ? '보내는 중' : '인증 메일 보내기'}</Button>
                    </div>
                </form>
            ) : (
                <div className="mt-4 flex flex-wrap gap-2">
                    <Button id="profile-email-edit" variant="secondary" onClick={() => setEditing(true)}>
                        {email ? '이메일 변경' : '이메일 등록'}
                    </Button>
                    {email && !verified && (
                        <Button variant="secondary" loading={sending} onClick={resend}>인증 메일 다시 보내기</Button>
                    )}
                </div>
            )}
        </Card>
    )
}
