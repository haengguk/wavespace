import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios'
import AuthCard from '../components/auth/AuthCard'
import { EMPTY_AGREEMENTS } from '../components/auth/agreementItems'
import { ProviderMark } from '../components/auth/SocialMarks'
import SignupAgreements from '../components/auth/SignupAgreements'
import UsernameField from '../components/auth/UsernameField'
import { startMailWait } from '../components/auth/verificationMailWait'
import { Button, ErrorNotice } from '../components/ui'
import { useAuth } from '../context/authState'
import { useToast } from '../context/toastState'
import useDocumentTitle from '../hooks/useDocumentTitle'
import useNoIndex from '../hooks/useNoIndex'
import useUsernameAvailability from '../hooks/useUsernameAvailability'
import { USERNAME_HINT, validateUsername } from '../utils/credentialRules'
import { logError } from '../utils/logError'
import { isRateLimited, rateLimitMessage } from '../utils/rateLimit'
import { providerLabel } from '../utils/socialLogin'

const DUPLICATE_USERNAME = '이미 사용 중인 사용자 이름입니다.'
const HINT = 'mt-1 text-sm text-mb-text-2'
// 서버 가입 티켓 유효 시간(SocialCookies.SIGNUP_TTL)과 같은 값. 응답에 만료 시각이 없어 남은 시간 대신 한도만 안내
const SIGNUP_LIMIT_MINUTES = 10

// 소셜 계정으로 처음 온 사람이 사용자 이름과 약관 동의만 마치는 화면. 제공자 정보는 서버가 서명한 쿠키에 있고 여기서는 읽어 보여 줄 뿐
export default function SocialSignupPage() {
    useDocumentTitle('소셜 계정으로 가입')
    useNoIndex()
    const navigate = useNavigate()
    const { login } = useAuth()
    const toast = useToast()

    // loading | ready | expired | error
    const [phase, setPhase] = useState('loading')
    const [pending, setPending] = useState(null)
    const [username, setUsername] = useState('')
    const [usernameTouched, setUsernameTouched] = useState(false)
    const [usernameTaken, setUsernameTaken] = useState('')
    const [agreements, setAgreements] = useState(EMPTY_AGREEMENTS)
    const [agreementsTouched, setAgreementsTouched] = useState(false)
    const [error, setError] = useState('')
    const [submitting, setSubmitting] = useState(false)

    const fetchPending = () => {
        api.get('/api/auth/social/pending')
            .then((response) => {
                setPending(response.data)
                setUsername(response.data.suggestedUsername || '')
                setPhase('ready')
            })
            .catch((err) => {
                logError('소셜 가입 정보를 불러오지 못했습니다.', err)
                setPhase(err.response?.status === 404 ? 'expired' : 'error')
            })
    }

    useEffect(() => {
        fetchPending()
    }, [])

    const retryPending = () => {
        setPhase('loading')
        fetchPending()
    }

    const availability = useUsernameAvailability(username, { skip: phase !== 'ready' })
    const formatError = validateUsername(username) || (usernameTaken === username ? DUPLICATE_USERNAME : '')
    // 서버가 이미 쓸 수 없다고 답한 이름은 제출 전에 막음
    const usernameError = formatError || (availability.status === 'unavailable' ? availability.message : '')
    const agreementsComplete = Object.values(agreements).every(Boolean)
    const agreementsError = agreementsTouched && !agreementsComplete ? '필수 약관에 모두 동의해 주세요.' : ''
    const changeAgreements = (next) => {
        setAgreements(next)
        // 다 채운 뒤 하나를 다시 꺼도, 묶음을 떠나거나 제출할 때까지 오류를 미룸
        if (Object.values(next).every(Boolean)) setAgreementsTouched(false)
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        setError('')

        if (usernameError || !agreementsComplete) {
            setUsernameTouched(true)
            setAgreementsTouched(!agreementsComplete)
            const firstMissing = Object.keys(agreements).find((key) => !agreements[key])
            document.getElementById(usernameError ? 'social-signup-username' : `signup-agree-${firstMissing}`)?.focus()
            return
        }

        setSubmitting(true)
        try {
            const response = await api.post('/api/auth/social/signup', { username, agreements })
            const auth = response.data
            login(auth)
            if (auth.user?.email && !auth.user.emailVerified) {
                // 가입과 함께 보낸 메일. 인증 대기 화면에서 받기도 전에 다시 보내 한도를 쓰지 않도록 대기 시작
                startMailWait()
                toast('인증 메일을 보냈습니다. 메일함에서 인증을 마쳐 주세요.')
            }
            navigate('/welcome/1', { replace: true })
        } catch (err) {
            logError('소셜 가입에 실패했습니다.', err)
            if (err.response?.status === 404) {
                setPhase('expired')
            } else if (err.response?.status === 409 && err.response.data?.message === DUPLICATE_USERNAME) {
                // 확인한 뒤 그사이 다른 사람이 가져간 이름. 칸에 붙여 알리고 바로 고칠 수 있게 포커스
                setUsernameTaken(username)
                setUsernameTouched(true)
                setSubmitting(false)
                document.getElementById('social-signup-username')?.focus()
            } else {
                setError(
                    isRateLimited(err)
                        ? rateLimitMessage(err, '가입')
                        : err.response?.data?.message || '가입하지 못했습니다. 잠시 후 다시 시도해 주세요.',
                )
                setSubmitting(false)
            }
        }
    }

    if (phase === 'loading') {
        return (
            <AuthCard title="가입 정보를 확인하고 있습니다">
                <p role="status" className="mt-3 text-body text-mb-text-2">잠시만 기다려 주세요.</p>
            </AuthCard>
        )
    }

    if (phase === 'expired') {
        return (
            <AuthCard title="가입 시간이 지났습니다">
                <p className="mt-3 text-body leading-relaxed text-mb-text-2">
                    소셜 계정 확인 뒤 {SIGNUP_LIMIT_MINUTES}분 안에 가입을 마쳐야 합니다. 로그인 화면에서 다시 시도해 주세요.
                </p>
                <Button to="/login" className="mt-5 w-full">로그인 화면으로 이동</Button>
            </AuthCard>
        )
    }

    if (phase === 'error') {
        return (
            <AuthCard title="가입 정보를 불러오지 못했습니다">
                <p className="mt-3 text-body leading-relaxed text-mb-text-2">네트워크 상태를 확인하고 다시 시도해 주세요.</p>
                <Button className="mt-5 w-full" onClick={retryPending}>다시 시도</Button>
            </AuthCard>
        )
    }

    const label = providerLabel(pending.provider)

    return (
        <AuthCard
            title={`${label} 계정으로 가입`}
            footer={<>다른 방법으로 계속하려면 <Link to="/login" className="inline-flex min-h-11 items-center px-1 font-semibold text-mb-accent-text hover:underline">로그인 화면으로</Link></>}
        >
            <p className="mt-3 flex items-center gap-2 text-body text-mb-text-2">
                <ProviderMark provider={pending.provider} size={20} />
                {label} 계정 확인을 마쳤습니다. 다른 사람에게 보일 사용자 이름만 정하면 가입이 완료됩니다.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-mb-text-2">
                계정 확인 뒤 {SIGNUP_LIMIT_MINUTES}분 안에 가입을 마쳐 주세요. 시간이 지나면 로그인 화면에서 처음부터 다시 진행해야 합니다.
            </p>

            <form onSubmit={handleSubmit} className="mt-5" noValidate>
                {pending.email && (
                    <>
                        <p className="text-title font-semibold">이메일</p>
                        <p className="mt-2 text-body text-mb-text [overflow-wrap:anywhere]">{pending.email}</p>
                        <p className={HINT}>{label}에서 받은 주소입니다. 다른 회원에게 보이지 않습니다.</p>
                    </>
                )}

                <UsernameField
                    id="social-signup-username"
                    className={pending.email ? 'mt-4' : ''}
                    value={username}
                    onChange={setUsername}
                    onBlur={() => setUsernameTouched(true)}
                    error={usernameTouched ? formatError : ''}
                    availability={availability}
                    hint={<>리뷰와 댓글에 보이는 이름이며 나중에 바꿀 수 있습니다. <span className="min-[360px]:block">{USERNAME_HINT}</span></>}
                />

                <SignupAgreements
                    value={agreements}
                    onChange={changeAgreements}
                    onLeave={() => setAgreementsTouched(true)}
                    error={agreementsError}
                    noteId="social-signup-agreements-note"
                />
                <ErrorNotice id="social-signup-agreements-note" className="mt-1">{agreementsError}</ErrorNotice>

                <ErrorNotice className="mt-3">{error}</ErrorNotice>

                <Button type="submit" loading={submitting} className="mt-5 w-full">
                    {submitting ? '가입 중' : '가입하기'}
                </Button>
            </form>
        </AuthCard>
    )
}
