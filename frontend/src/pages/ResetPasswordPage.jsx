import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import { Button, ErrorNotice, PasswordInput } from '../components/ui'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import useUrlToken from '../hooks/useUrlToken'
import { PASSWORD_HINT, validatePassword } from '../utils/credentialRules'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'

const HINT = 'mt-1 text-sm text-mb-text-2'

// 서버는 링크 문제와 비밀번호 규칙 위반을 모두 400으로 주고, 링크 문제 문구에만 '링크'가 들어 있음
const isLinkProblem = (error) => error.response?.status === 400 && String(error.response?.data?.message ?? '').includes('링크')

export default function ResetPasswordPage() {
    useDocumentTitle('비밀번호 재설정')
    useNoIndex()
    const token = useUrlToken()
    const navigate = useNavigate()
    const { user, logout } = useAuth()
    const toast = useToast()
    const [password, setPassword] = useState('')
    const [confirm, setConfirm] = useState('')
    const [touched, setTouched] = useState({ password: false, confirm: false })
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const [linkInvalid, setLinkInvalid] = useState(!token)

    const fieldErrors = {
        password: validatePassword(password),
        confirm: confirm && confirm !== password ? '비밀번호가 서로 일치하지 않습니다.' : (confirm ? '' : '비밀번호를 한 번 더 입력해 주세요.'),
    }
    const shown = {
        password: touched.password ? fieldErrors.password : '',
        confirm: touched.confirm ? fieldErrors.confirm : '',
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        setError('')
        if (fieldErrors.password || fieldErrors.confirm) {
            setTouched({ password: true, confirm: true })
            document.getElementById(fieldErrors.password ? 'reset-password' : 'reset-confirm')?.focus()
            return
        }

        setLoading(true)
        try {
            await api.post('/api/auth/password-reset/confirm', { token, newPassword: password })
        } catch (err) {
            logError(err)
            if (isLinkProblem(err)) {
                setLinkInvalid(true)
            } else if (isRateLimited(err)) {
                setError(rateLimitMessage(err, '비밀번호 재설정'))
            } else {
                setError(err.response?.status === 400 && err.response?.data?.message
                    ? err.response.data.message
                    : '비밀번호를 바꾸지 못했습니다. 잠시 후 다시 시도해 주세요.')
            }
            setLoading(false)
            return
        }

        // 서버가 모든 로그인 유지를 끊었으므로 이 기기의 로그인 상태도 정리한 뒤 새 비밀번호로 로그인
        if (user) logout()
        toast('비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.')
        navigate('/login', { replace: true })
    }

    if (linkInvalid) {
        return (
            <AuthCard title="재설정 링크를 사용할 수 없습니다">
                <p role="alert" className="mt-3 text-body leading-relaxed text-mb-text-2">
                    링크가 만료되었거나 이미 사용되었습니다. 재설정 링크는 메일을 받고 30분 동안 한 번만 사용할 수 있습니다.
                </p>
                <Button to="/find-account" className="mt-5 w-full">재설정 메일 다시 받기</Button>
            </AuthCard>
        )
    }

    return (
        <AuthCard
            title="새 비밀번호 설정"
            footer={<Link to="/login" className="inline-flex h-11 items-center px-1 font-semibold text-mb-accent-text hover:underline">로그인으로 돌아가기</Link>}
        >
            <form onSubmit={handleSubmit} className="mt-5" noValidate>
                <label htmlFor="reset-password" className="block text-title font-semibold">새 비밀번호</label>
                <PasswordInput
                    soft
                    id="reset-password"
                    className="mt-2"
                    revealLabel="새 비밀번호 보기"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                    autoComplete="new-password"
                    aria-invalid={Boolean(shown.password)}
                    aria-describedby="reset-password-note"
                    required
                />
                {shown.password
                    ? <ErrorNotice id="reset-password-note" className="mt-1">{shown.password}</ErrorNotice>
                    : <p id="reset-password-note" className={HINT}>{PASSWORD_HINT} 변경하면 모든 기기에서 로그아웃됩니다.</p>}

                <label htmlFor="reset-confirm" className="mt-4 block text-title font-semibold">새 비밀번호 확인</label>
                <PasswordInput
                    soft
                    id="reset-confirm"
                    className="mt-2"
                    revealLabel="새 비밀번호 확인 보기"
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, confirm: true }))}
                    autoComplete="new-password"
                    aria-invalid={Boolean(shown.confirm)}
                    aria-describedby={shown.confirm ? 'reset-confirm-note' : undefined}
                    required
                />
                <ErrorNotice id="reset-confirm-note" className="mt-1">{shown.confirm}</ErrorNotice>

                <ErrorNotice className="mt-3">{error}</ErrorNotice>

                <Button type="submit" loading={loading} className="mt-5 w-full">
                    {loading ? '바꾸는 중' : '비밀번호 바꾸기'}
                </Button>
            </form>
        </AuthCard>
    )
}
