import { useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import { Button, ErrorNotice, SOFT_FIELD_CLASS } from '../components/ui'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import { EMAIL_HINT, validateEmail } from '../utils/emailRules'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'

const FIELD = `mt-2 h-11 ${SOFT_FIELD_CLASS}`

const FOOTER = (
    <>기억나셨나요? <Link to="/login" className="inline-flex h-11 items-center px-1 font-semibold text-mb-accent-text hover:underline">로그인</Link></>
)

// 계정이 있든 없든 서버가 항상 같은 응답을 주므로 화면도 항상 같은 안내만 보여 줌
export default function FindAccountPage() {
    useDocumentTitle('아이디·비밀번호 찾기')
    useNoIndex()
    const [email, setEmail] = useState('')
    const [touched, setTouched] = useState(false)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const [sent, setSent] = useState(false)

    const fieldError = validateEmail(email)
    const shown = touched ? fieldError : ''

    const handleSubmit = async (event) => {
        event.preventDefault()
        setError('')
        if (fieldError) {
            setTouched(true)
            document.getElementById('find-email')?.focus()
            return
        }

        setLoading(true)
        try {
            await api.post('/api/auth/password-reset/request', { email: email.trim() })
            setSent(true)
        } catch (err) {
            logError(err)
            setError(isRateLimited(err)
                ? rateLimitMessage(err, '요청')
                : '요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.')
        } finally {
            setLoading(false)
        }
    }

    if (sent) {
        return (
            <AuthCard title="메일을 확인해 주세요" footer={FOOTER}>
                <p role="status" className="mt-3 text-body leading-relaxed text-mb-text">
                    인증된 이메일이라면 아이디와 재설정 링크를 보냈습니다.
                </p>
                <p className="mt-2 text-sm leading-relaxed text-mb-text-2">
                    링크는 30분 동안만 사용할 수 있습니다. 메일이 보이지 않으면 스팸함을 확인하거나 잠시 후 다시 요청해 주세요.
                    가입할 때 쓴 이메일이라도 인증하지 않았다면 메일을 받을 수 없습니다.
                </p>
                <Button variant="secondary" className="mt-5 w-full" onClick={() => setSent(false)}>다른 이메일로 다시 요청</Button>
            </AuthCard>
        )
    }

    return (
        <AuthCard title="아이디·비밀번호 찾기" footer={FOOTER}>
            <p className="mt-3 text-body leading-relaxed text-mb-text-2">
                인증한 이메일을 입력하면 아이디와 비밀번호 재설정 링크를 보내 드립니다.
            </p>
            <form onSubmit={handleSubmit} className="mt-5" noValidate>
                <label htmlFor="find-email" className="block text-title font-semibold">이메일</label>
                <input
                    id="find-email"
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    onBlur={() => setTouched(true)}
                    className={FIELD}
                    autoComplete="email"
                    aria-invalid={Boolean(shown)}
                    aria-describedby="find-email-note"
                    required
                />
                {shown
                    ? <ErrorNotice id="find-email-note" className="mt-1">{shown}</ErrorNotice>
                    : <p id="find-email-note" className="mt-1 text-sm text-mb-text-2">{EMAIL_HINT}</p>}

                <ErrorNotice className="mt-3">{error}</ErrorNotice>

                <Button type="submit" loading={loading} className="mt-5 w-full">
                    {loading ? '보내는 중' : '메일 보내기'}
                </Button>
            </form>
        </AuthCard>
    )
}
