import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import SocialLoginButtons from '../components/auth/SocialLoginButtons'
import { Avatar, Button, ErrorNotice, PasswordInput, SOFT_FIELD_CLASS, SubjectArt } from '../components/ui'
import { useAuth } from '../context/authState'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'
import { afterLoginPath, afterLoginState } from '../utils/authRedirect'
import { loginMessage } from '../utils/loginPrompt'
import { returnPath, returnState } from '../utils/resumeRating'
import { oauthErrorMessage } from '../utils/socialLogin'
import useDocumentTitle from '../hooks/useDocumentTitle'
import { CONTACT_EMAIL, operatorValue } from '../legal/contact'

const NOTICE_TEXT = {
    passwordChanged: '비밀번호를 변경했습니다. 새 비밀번호로 다시 로그인해 주세요.',
    passwordSet: '비밀번호를 설정했습니다. 이제 아이디와 비밀번호로도 로그인할 수 있습니다. 다시 로그인해 주세요.',
}

const FIELD = `mt-2 h-11 ${SOFT_FIELD_CLASS}`
const FIELD_IDS = { loginId: 'login-username', password: 'login-password' }
const EMPTY_MESSAGES = { loginId: '아이디 또는 이메일을 입력해 주세요.', password: '비밀번호를 입력해 주세요.' }
const NO_ERRORS = { loginId: '', password: '' }

// 정지 안내 뒤에 붙이는 문의 경로. 운영자 연락처는 개인정보처리방침·푸터와 같은 값
const SUSPENSION_CONTACT = `문의: ${operatorValue(CONTACT_EMAIL, '연락처')}`

export default function LoginPage() {
    useDocumentTitle('로그인')
    const [formData, setFormData] = useState({ loginId: '', password: '' })
    const [fieldErrors, setFieldErrors] = useState(NO_ERRORS)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)
    const navigate = useNavigate()
    const location = useLocation()
    const { user, notice, login } = useAuth()
    const [searchParams, setSearchParams] = useSearchParams()
    // 소셜 로그인이 돌려보낸 사유는 한 번만 보여 주고 주소에서 지움. 새로고침해도 다시 뜨지 않음
    const [oauthError] = useState(() => {
        const code = searchParams.get('oauthError')
        const message = oauthErrorMessage(code)
        return code === 'suspended' ? `${message} ${SUSPENSION_CONTACT}` : message
    })
    const from = location.state?.from
    const destination = from?.pathname
        ? from.pathname + (from.search || '') + (from.hash || '')
        : '/'
    // 평가하려다 온 경우 무엇을 이어서 하는지 보이고, 고른 별점을 돌아갈 화면으로 넘김
    const resume = from?.pathname ? location.state?.resume ?? null : null
    const destinationState = resume ? returnState(from, resume) : undefined
    // 좋아요·리스트 담기·팔로우 등 다른 동작을 하려다 온 경우의 안내
    const prompt = resume
        ? { ...resume, message: loginMessage.resumeRating(resume.rating) }
        : from?.pathname ? location.state?.prompt ?? null : null

    useEffect(() => {
        if (!searchParams.has('oauthError')) return
        const rest = new URLSearchParams(searchParams)
        rest.delete('oauthError')
        setSearchParams(rest, { replace: true })
    }, [searchParams, setSearchParams])

    const update = (name, value) => {
        setFormData((prev) => ({ ...prev, [name]: value }))
        setFieldErrors((prev) => ({ ...prev, [name]: '' }))
    }

    const handleSubmit = async (e) => {
        e.preventDefault()
        setError('')

        // 브라우저가 자동으로 채운 값은 입력 이벤트 없이 칸에만 있을 수 있어 실제 칸의 값을 사용
        const fieldValue = (name) => document.getElementById(FIELD_IDS[name]).value
        const credentials = { loginId: fieldValue('loginId'), password: fieldValue('password') }
        setFormData(credentials)
        const nextErrors = {
            loginId: credentials.loginId.trim() ? '' : EMPTY_MESSAGES.loginId,
            password: credentials.password ? '' : EMPTY_MESSAGES.password,
        }
        setFieldErrors(nextErrors)
        const emptyField = Object.keys(FIELD_IDS).find((name) => nextErrors[name])
        if (emptyField) {
            document.getElementById(FIELD_IDS[emptyField]).focus()
            return
        }

        setLoading(true)
        try {
            const response = await api.post('/api/auth/login', credentials)
            const auth = response.data
            if (!auth?.accessToken || !auth.user) {
                setError('로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.')
                setLoading(false)
                return
            }
            login(auth)

            // 이메일 인증 대기·온보딩 미완료 계정은 로그인 직후에만 그 화면으로 보냄.
            // 다음 화면을 받는 동안 이 화면이 남아 있으므로 loading은 켜 둠. 끄면 아래 Navigate가 목적지를 덮어씀
            const next = afterLoginPath(auth.user, destination)
            const state = next === destination
                ? destinationState
                : afterLoginState(next, resume ? returnPath(destination, resume) : destination)
            navigate(next, { replace: true, state })
        } catch (err) {
            logError(err)
            const status = err.response?.status
            if (isRateLimited(err)) {
                setError(rateLimitMessage(err, '로그인'))
            } else if (err.response?.data?.code === 'ACCOUNT_SUSPENDED') {
                // 서버가 비밀번호 확인 뒤에만 주는 정지 안내. 기한은 서버 문구, 문의 경로는 화면에서 덧붙임
                setError(`${err.response.data.message || '이용이 정지된 계정입니다.'} ${SUSPENSION_CONTACT}`)
            } else {
                setError(
                    status === 400 || status === 401 || status === 403
                        ? '아이디 또는 비밀번호가 올바르지 않습니다.'
                        : '서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
                )
            }
            setLoading(false)
        }
    }

    // 다른 탭에서 로그인했거나 이미 로그인한 상태로 들어온 경우. 제출 중에는 아래의 직접 이동이 맡음
    if (user && !loading) return <Navigate to={destination} replace state={destinationState} />

    return (
        <AuthCard
            title="로그인"
            footer={<>아직 계정이 없으신가요? <Link to="/signup" className="inline-flex min-h-11 items-center px-1 font-semibold text-mb-accent-text hover:underline">회원가입</Link></>}
        >
            {NOTICE_TEXT[notice] && (
                <p role="status" className="mt-3 text-body text-mb-text-2">{NOTICE_TEXT[notice]}</p>
            )}
            <ErrorNotice className="mt-3">{oauthError}</ErrorNotice>
            {prompt && (
                <div className="mt-4 flex items-center gap-3">
                    {prompt.member
                        ? <Avatar name={prompt.member.username} path={prompt.member.avatarPath} size={48} />
                        : <SubjectArt shape={prompt.shape} name={prompt.title} src={prompt.cover} photo={prompt.photo} size={48} className="shrink-0" />}
                    <div className="min-w-0">
                        {prompt.title && <p className="truncate text-title font-semibold text-mb-text">{prompt.title}</p>}
                        <p className="text-sm text-mb-text-2 [overflow-wrap:anywhere]">{prompt.message}</p>
                    </div>
                </div>
            )}
            <SocialLoginButtons redirect={resume ? returnPath(destination, resume) : destination} />
            <form onSubmit={handleSubmit} className="mt-5" noValidate>
                <label htmlFor="login-username" className="block text-title font-semibold">아이디 또는 이메일</label>
                <input
                    id="login-username"
                    type="text"
                    value={formData.loginId}
                    onChange={(e) => update('loginId', e.target.value)}
                    className={FIELD}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-invalid={Boolean(fieldErrors.loginId)}
                    aria-describedby={fieldErrors.loginId ? 'login-username-error' : undefined}
                    required
                />
                <ErrorNotice id="login-username-error" className="mt-1">{fieldErrors.loginId}</ErrorNotice>

                <label htmlFor="login-password" className="mt-4 block text-title font-semibold">비밀번호</label>
                <PasswordInput
                    soft
                    id="login-password"
                    className="mt-2"
                    value={formData.password}
                    onChange={(e) => update('password', e.target.value)}
                    autoComplete="current-password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    required
                />
                <ErrorNotice id="login-password-error" className="mt-1">{fieldErrors.password}</ErrorNotice>

                <ErrorNotice className="mt-3">{error}</ErrorNotice>

                <Button type="submit" loading={loading} className="mt-5 w-full">
                    {loading ? '로그인 중' : '로그인'}
                </Button>
                <p className="mt-2 text-center">
                    <Link to="/find-account" className="inline-flex h-11 items-center px-2 text-title font-semibold text-mb-accent-text hover:underline">아이디·비밀번호 찾기</Link>
                </p>
            </form>
        </AuthCard>
    )
}
