import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import SocialLoginButtons from '../components/auth/SocialLoginButtons'
import { EMPTY_AGREEMENTS } from '../components/auth/agreementItems'
import SignupAgreements from '../components/auth/SignupAgreements'
import UsernameField from '../components/auth/UsernameField'
import { startMailWait } from '../components/auth/verificationMailWait'
import { Button, ErrorNotice, PasswordInput, SOFT_FIELD_CLASS } from '../components/ui'
import { useAuth } from '../context/authState'
import {
    LOGIN_ID_HINT,
    PASSWORD_HINT,
    USERNAME_HINT,
    normalizeLoginId,
    validateLoginId,
    validatePassword,
    validateUsername,
} from '../utils/credentialRules'
import { afterLoginPath } from '../utils/authRedirect'
import { EMAIL_HINT, validateEmail } from '../utils/emailRules'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'
import useAfterPress from '../hooks/useAfterPress'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useUsernameAvailability from '../hooks/useUsernameAvailability'

const FIELD = `mt-2 h-11 ${SOFT_FIELD_CLASS}`
const HINT = 'mt-1 text-sm text-mb-text-2'
const FIELDS = ['loginId', 'password', 'username', 'email']
const UNTOUCHED = Object.fromEntries(FIELDS.map((name) => [name, false]))
const ALL_TOUCHED = Object.fromEntries(FIELDS.map((name) => [name, true]))
const RULES_VISIBLE = { hintVisible: true }
// 로그인 아이디는 확인 API가 없어 제출 뒤 409로만 알 수 있으므로, 서버 문구로 어느 칸인지 가려 그 칸에 붙임
const CONFLICT_FIELDS = {
    '이미 사용 중인 아이디입니다.': 'loginId',
    '이미 사용 중인 사용자 이름입니다.': 'username',
}

export default function SignupPage() {
    useDocumentTitle('회원가입')
    const [formData, setFormData] = useState({ loginId: '', password: '', username: '', email: '' })
    const [agreements, setAgreements] = useState(EMPTY_AGREEMENTS)
    const [agreementsTouched, setAgreementsTouched] = useState(false)
    // 입력칸을 한 번 벗어났거나 제출을 시도한 뒤부터 오류를 보여 준다.
    const [touched, setTouched] = useState(UNTOUCHED)
    const [error, setError] = useState('')
    const [serverErrors, setServerErrors] = useState({})
    const [loading, setLoading] = useState(false)
    const [success, setSuccess] = useState(false)
    const navigate = useNavigate()
    const { login } = useAuth()
    const availability = useUsernameAvailability(formData.username)
    const afterPress = useAfterPress()

    const fieldErrors = {
        loginId: validateLoginId(formData.loginId, RULES_VISIBLE) || serverErrors.loginId || '',
        password: validatePassword(formData.password, RULES_VISIBLE),
        // 서버가 이미 쓸 수 없다고 답한 이름은 제출 전에 막음
        username: validateUsername(formData.username) || serverErrors.username
            || (availability.status === 'unavailable' ? availability.message : ''),
        email: validateEmail(formData.email),
    }
    const shown = Object.fromEntries(FIELDS.map((name) => [name, touched[name] ? fieldErrors[name] : '']))
    const touch = (name) => afterPress(() => setTouched((prev) => ({ ...prev, [name]: true })))
    const describedBy = (name) => `signup-${name}-note${shown[name] ? ` signup-${name}-error` : ''}`
    const update = (name, value) => {
        setFormData((prev) => ({ ...prev, [name]: value }))
        setServerErrors((prev) => (prev[name] ? { ...prev, [name]: '' } : prev))
    }
    const agreementsComplete = Object.values(agreements).every(Boolean)
    const agreementsError = agreementsTouched && !agreementsComplete ? '필수 약관에 모두 동의해 주세요.' : ''
    const changeAgreements = (next) => {
        setAgreements(next)
        // 다 채운 뒤 하나를 다시 꺼도, 묶음을 떠나거나 제출할 때까지 오류를 미룸
        if (Object.values(next).every(Boolean)) setAgreementsTouched(false)
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        const invalidField = FIELDS.find((name) => fieldErrors[name])
        if (invalidField || !agreementsComplete) {
            setTouched(ALL_TOUCHED)
            setAgreementsTouched(!agreementsComplete)
            const firstMissing = Object.keys(agreements).find((key) => !agreements[key])
            document.getElementById(invalidField ? `signup-${invalidField}` : `signup-agree-${firstMissing}`)?.focus()
            return
        }

        const credentials = { loginId: formData.loginId, password: formData.password }
        setLoading(true)
        try {
            await api.post('/api/auth/signup', {
                ...credentials,
                username: formData.username,
                email: formData.email.trim(),
                agreements,
            })
        } catch (err) {
            logError(err)
            const message = err.response?.data?.message
            const conflictField = err.response?.status === 409 ? CONFLICT_FIELDS[message] : null
            if (conflictField) {
                setServerErrors({ [conflictField]: message })
                setTouched((prev) => ({ ...prev, [conflictField]: true }))
                setLoading(false)
                document.getElementById(`signup-${conflictField}`)?.focus()
                return
            }
            setError(
                isRateLimited(err)
                    ? rateLimitMessage(err, '가입')
                    : err.response?.data?.message || '회원가입하지 못했습니다. 잠시 후 다시 시도해 주세요.',
            )
            setLoading(false)
            return
        }

        // 가입과 함께 서버가 인증 메일 발송. 인증 대기 화면에서 받기도 전에 다시 보내 한도를 쓰지 않도록 대기 시작
        startMailWait()

        // 가입 직후 같은 자격 증명으로 로그인해 이메일 인증 대기 화면으로 이어 간다. 로그인에 실패하면 로그인 화면 안내로 돌아간다.
        try {
            const response = await api.post('/api/auth/login', credentials)
            if (response.data?.accessToken && response.data.user) {
                login(response.data)
                navigate(afterLoginPath(response.data.user), { replace: true })
                return
            }
        } catch (err) {
            logError(err)
        }
        setSuccess(true)
        setLoading(false)
    }

    if (success) {
        return (
            <AuthCard title="가입이 완료되었습니다">
                <p className="mt-3 text-body text-mb-text-2" role="status">인증 메일을 보냈습니다. 메일의 버튼을 눌러 인증한 뒤 같은 아이디와 비밀번호로 로그인해 주세요.</p>
                <Button to="/login" className="mt-5 w-full">로그인 화면으로 이동</Button>
            </AuthCard>
        )
    }

    return (
        <AuthCard
            title="회원가입"
            footer={<>이미 계정이 있으신가요? <Link to="/login" className="inline-flex min-h-11 items-center px-1 font-semibold text-mb-accent-text hover:underline">로그인</Link></>}
        >
            <SocialLoginButtons redirect="/" note="처음이어도 소셜 계정으로 바로 가입할 수 있습니다." />
            <form onSubmit={handleSubmit} className="mt-5" noValidate>
                <label htmlFor="signup-loginId" className="block text-title font-semibold">아이디</label>
                <input
                    id="signup-loginId"
                    type="text"
                    value={formData.loginId}
                    onChange={(e) => update('loginId', normalizeLoginId(e.target.value))}
                    onBlur={() => touch('loginId')}
                    className={FIELD}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={Boolean(shown.loginId)}
                    aria-describedby={describedBy('loginId')}
                    required
                />
                <p id="signup-loginId-note" className={HINT}>로그인할 때만 쓰고 다른 사람에게 보이지 않습니다. <span className="min-[360px]:block">{LOGIN_ID_HINT}</span></p>
                <ErrorNotice id="signup-loginId-error" className="mt-1">{shown.loginId}</ErrorNotice>

                <label htmlFor="signup-password" className="mt-4 block text-title font-semibold">비밀번호</label>
                <PasswordInput
                    soft
                    id="signup-password"
                    className="mt-2"
                    value={formData.password}
                    onChange={(e) => update('password', e.target.value)}
                    onBlur={() => touch('password')}
                    autoComplete="new-password"
                    aria-invalid={Boolean(shown.password)}
                    aria-describedby={describedBy('password')}
                    required
                />
                <p id="signup-password-note" className={HINT}>{PASSWORD_HINT}</p>
                <ErrorNotice id="signup-password-error" className="mt-1">{shown.password}</ErrorNotice>

                <UsernameField
                    id="signup-username"
                    className="mt-4"
                    value={formData.username}
                    onChange={(value) => update('username', value)}
                    onBlur={() => touch('username')}
                    error={touched.username ? validateUsername(formData.username) || serverErrors.username || '' : ''}
                    availability={availability}
                    hint={<>리뷰와 댓글에 보이는 이름이며 나중에 바꿀 수 있습니다. <span className="min-[360px]:block">{USERNAME_HINT}</span></>}
                />

                <label htmlFor="signup-email" className="mt-4 block text-title font-semibold">이메일</label>
                <input
                    id="signup-email"
                    type="email"
                    inputMode="email"
                    value={formData.email}
                    onChange={(e) => update('email', e.target.value)}
                    onBlur={() => touch('email')}
                    className={FIELD}
                    autoComplete="email"
                    aria-invalid={Boolean(shown.email)}
                    aria-describedby={describedBy('email')}
                    required
                />
                <p id="signup-email-note" className={HINT}>{EMAIL_HINT} 인증 메일을 보내 드립니다.</p>
                <ErrorNotice id="signup-email-error" className="mt-1">{shown.email}</ErrorNotice>

                <SignupAgreements
                    value={agreements}
                    onChange={changeAgreements}
                    onLeave={() => setAgreementsTouched(true)}
                    error={agreementsError}
                    noteId="signup-agreements-note"
                />
                <ErrorNotice id="signup-agreements-note" className="mt-1">{agreementsError}</ErrorNotice>

                <ErrorNotice className="mt-3">{error}</ErrorNotice>

                <Button type="submit" loading={loading} className="mt-5 w-full">
                    {loading ? '가입 중' : '회원가입'}
                </Button>
            </form>
        </AuthCard>
    )
}
