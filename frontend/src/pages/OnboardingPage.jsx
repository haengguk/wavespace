import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios'
import { SITE_NAME } from '../brand'
import OnboardingLayout, { TOTAL_STEPS } from '../components/onboarding/OnboardingLayout'
import StepGenres from '../components/onboarding/StepGenres'
import StepCommunity from '../components/onboarding/StepCommunity'
import StepProfile from '../components/onboarding/StepProfile'
import StepRate from '../components/onboarding/StepRate'
import StepTour from '../components/onboarding/StepTour'
import StepWelcome from '../components/onboarding/StepWelcome'
import { EmptyState, Skeleton } from '../components/ui'

const STEP_TITLES = ['환영', '프로필', '장르 선택', '첫 평가', '커뮤니티', '둘러보기']
const SAVE_ERROR = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'

const parseStep = (value) => {
    const number = Number(value)
    return Number.isInteger(number) && number >= 1 && number <= TOTAL_STEPS ? number : null
}

export default function OnboardingPage() {
    const { step: stepParam } = useParams()
    const step = parseStep(stepParam)
    const navigate = useNavigate()
    const location = useLocation()
    const [me, setMe] = useState(null)
    const [loadState, setLoadState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const saveRef = useRef(null)
    const direction = location.state?.dir === 'prev' ? 'prev' : 'next'

    useEffect(() => {
        let active = true
        api.get('/api/users/me')
            .then((response) => {
                if (!active) return
                setMe(response.data)
                setLoadState('ready')
            })
            .catch((fetchError) => {
                console.error('내 정보를 불러오지 못했습니다.', fetchError)
                if (active) setLoadState('error')
            })
        return () => { active = false }
    }, [retryKey])

    useEffect(() => {
        if (!step || loadState !== 'ready') return undefined
        const previousTitle = document.title
        document.title = `${STEP_TITLES[step - 1]} · ${SITE_NAME}`
        document.getElementById('onboarding-title')?.focus({ preventScroll: true })
        return () => { document.title = previousTitle }
    }, [step, loadState])

    const updateMe = useCallback((patch) => setMe((prev) => ({ ...prev, ...patch })), [])

    if (!step) return <Navigate to="/welcome/1" replace />

    if (loadState === 'loading') {
        return (
            <div className="mx-auto max-w-[1120px] px-4 pt-16 md:px-6" aria-busy="true">
                <Skeleton height={240} borderRadius={12} />
            </div>
        )
    }

    if (loadState === 'error') {
        return (
            <div className="mx-auto max-w-[560px] px-4 pt-16 md:px-6">
                <EmptyState
                    title="온보딩을 불러오지 못했어요"
                    description="네트워크 상태를 확인하고 다시 시도해 주세요."
                    actionLabel="다시 시도"
                    onAction={() => { setLoadState('loading'); setRetryKey((key) => key + 1) }}
                />
            </div>
        )
    }

    // 다시 보기로 들어온 사용자는 이미 완료 상태이므로 프로필로 돌려보낸다.
    const revisit = me.onboardingCompleted
    const exitTo = revisit ? '/profile' : '/'

    const goTo = (target, dir) => navigate(`/welcome/${target}`, { state: { dir } })

    // 완료 표시는 둘러보기 화면을 나갈 때만 한다.
    const leave = async (destination) => {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            if (!revisit) await api.post('/api/users/me/onboarding/complete')
            navigate(destination, { replace: true })
        } catch (leaveError) {
            console.error('온보딩을 완료하지 못했습니다.', leaveError)
            setError(leaveError.response?.data?.message || SAVE_ERROR)
            setBusy(false)
        }
    }

    const handleNext = async () => {
        if (busy) return
        setError('')
        if (step === TOTAL_STEPS) {
            await leave(exitTo)
            return
        }
        setBusy(true)
        try {
            await saveRef.current?.()
        } catch (saveError) {
            console.error('온보딩 단계를 저장하지 못했습니다.', saveError)
            setError(saveError.response?.data?.message || SAVE_ERROR)
            setBusy(false)
            return
        }
        setBusy(false)
        goTo(step + 1, 'next')
    }

    const stepProps = { me, updateMe, saveRef }

    return (
        <OnboardingLayout
            step={step}
            onPrev={() => goTo(step - 1, 'prev')}
            onNext={handleNext}
            nextLabel={step === TOTAL_STEPS ? (revisit ? '프로필로 돌아가기' : '시작하기') : '다음'}
            busy={busy}
            error={error}
            laterTo={exitTo}
        >
            <div key={step} className={direction === 'prev' ? 'mb-step-in-prev' : 'mb-step-in-next'}>
                {step === 1 && <StepWelcome me={me} />}
                {step === 2 && <StepProfile {...stepProps} />}
                {step === 3 && <StepGenres {...stepProps} />}
                {step === 4 && <StepRate me={me} />}
                {step === 5 && <StepCommunity onSkip={() => goTo(step + 1, 'next')} />}
                {step === 6 && <StepTour onLeave={leave} />}
            </div>
        </OnboardingLayout>
    )
}
