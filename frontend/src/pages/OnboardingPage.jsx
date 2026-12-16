import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios'
import { SITE_NAME } from '../brand'
import UnsavedDialog from '../components/content/UnsavedDialog'
import OnboardingLayout, { OnboardingTopBar, TOTAL_STEPS } from '../components/onboarding/OnboardingLayout'
import StepGenres from '../components/onboarding/StepGenres'
import StepFollow from '../components/onboarding/StepFollow'
import StepRate from '../components/onboarding/StepRate'
import StepTour from '../components/onboarding/StepTour'
import { moodOf } from '../components/onboarding/genreMood'
import { EmptyState, Skeleton } from '../components/ui'
import { useAuth } from '../context/authState'
import { postAuthMessage, subscribeAuthMessages } from '../utils/authChannel'
import { avatarColors } from '../utils/avatarTone'
import { logError } from '../utils/logError'

const STEP_TITLES = ['장르 선택', '첫 평가', '팔로우', '마무리']
// 선호 장르만 바꾸러 올 때의 주소. 온보딩을 미룬 사람도 여기로 오므로 완료 여부가 아니라 주소로 구분
const GENRES_ONLY = 'genres'
const SAVE_ERROR = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'

const parseStep = (value) => {
    const number = Number(value)
    return Number.isInteger(number) && number >= 1 && number <= TOTAL_STEPS ? number : null
}

export default function OnboardingPage() {
    const { step: stepParam } = useParams()
    const singleStepEdit = stepParam === GENRES_ONLY
    const step = singleStepEdit ? 1 : parseStep(stepParam)
    const navigate = useNavigate()
    const location = useLocation()
    const { updateUser } = useAuth()
    const [me, setMe] = useState(null)
    const [loadState, setLoadState] = useState('loading')
    const [retryKey, setRetryKey] = useState(0)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [leaveAsk, setLeaveAsk] = useState(false)
    // 장르·평가 단계가 고른 것에 맞춰 바꾼 광원 색. 그 단계에 있을 때만 씀
    const [glowOverride, setGlowOverride] = useState({ step: null, colors: null })
    // 단계마다 고르거나 평가한 수. 0이면 아래 단추가 '건너뛰기'
    const [counts, setCounts] = useState({})
    const [followed, setFollowed] = useState(() => new Set())
    const saveRef = useRef(null)
    const dirtyRef = useRef(false)
    const errorRef = useRef(null)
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
                logError('내 정보를 불러오지 못했습니다.', fetchError)
                if (active) setLoadState('error')
            })
        return () => { active = false }
    }, [retryKey])

    // 두 탭에 온보딩이 열린 채 한쪽에서 끝내면 남은 탭은 홈으로. 마친 뒤 다시 보기로 들어온 탭은 그대로
    const firstRun = me?.onboardingCompleted === false && !singleStepEdit
    useEffect(() => {
        if (!firstRun) return undefined
        return subscribeAuthMessages((type) => {
            if (type !== 'onboarding-completed') return
            updateUser({ onboardingCompleted: true })
            navigate('/', { replace: true })
        })
    }, [firstRun, navigate, updateUser])

    useEffect(() => {
        if (!step || loadState !== 'ready') return undefined
        const previousTitle = document.title
        document.title = `${STEP_TITLES[step - 1]} · ${SITE_NAME}`
        document.getElementById('onboarding-title')?.focus({ preventScroll: true })
        return () => { document.title = previousTitle }
    }, [step, loadState])

    // 경로 이동 초점(RouteFocus)이 온보딩을 건너뛰므로 오류 제목에도 직접 초점. 다시 시도가 또 실패해도 같은 자리
    useEffect(() => {
        if (loadState !== 'error') return
        const heading = errorRef.current?.querySelector('h1')
        if (!heading) return
        heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
    }, [loadState])

    const updateMe = useCallback((patch) => setMe((prev) => ({ ...prev, ...patch })), [])
    const setGlowFor = useCallback((target, colors) => setGlowOverride({ step: target, colors }), [])
    const setGenreCount = useCallback((count) => setCounts((prev) => ({ ...prev, 1: count })), [])
    const setRateCount = useCallback((count) => setCounts((prev) => ({ ...prev, 2: count })), [])
    const changeFollow = useCallback((id, next) => setFollowed((prev) => {
        const ids = new Set(prev)
        if (next) ids.add(id)
        else ids.delete(id)
        return ids
    }), [])

    if (!step) return <Navigate to="/welcome/1" replace />

    if (loadState === 'loading') {
        return (
            <>
                <OnboardingTopBar />
                <div className="mx-auto max-w-[1120px] px-4 pt-10 md:px-6" aria-busy="true">
                    <Skeleton height={240} borderRadius={12} />
                </div>
            </>
        )
    }

    if (loadState === 'error') {
        return (
            <>
                <OnboardingTopBar />
                <div ref={errorRef} className="mx-auto max-w-[560px] px-4 pt-10 md:px-6">
                    <EmptyState
                        titleAs="h1"
                        role="alert"
                        title="온보딩을 불러오지 못했습니다"
                        description="네트워크 상태를 확인하고 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={() => { setLoadState('loading'); setRetryKey((key) => key + 1) }}
                    />
                </div>
            </>
        )
    }

    // 다시 보기로 들어온 사용자는 이미 완료 상태이므로 returnTo 또는 프로필로 복귀.
    // 선호 장르만 바꾸러 온 경우 나머지 단계를 거치지 않고 저장 즉시 복귀
    const revisit = me.onboardingCompleted
    const rawReturnTo = location.state?.returnTo
    const safeReturnTo = typeof rawReturnTo === 'string' && rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') ? rawReturnTo : null
    const exitTo = safeReturnTo || (revisit || singleStepEdit ? '/profile' : '/')

    const goTo = (target, dir) => navigate(`/welcome/${target}`, { state: { ...location.state, dir } })

    const finish = async (destination) => {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            if (!revisit) {
                await api.post('/api/users/me/onboarding/complete')
                updateUser({ onboardingCompleted: true })
                postAuthMessage('onboarding-completed')
            }
            navigate(destination, { replace: true })
        } catch (leaveError) {
            logError('온보딩을 완료하지 못했습니다.', leaveError)
            setError(leaveError.response?.data?.message || SAVE_ERROR)
            setBusy(false)
        }
    }

    const handleNext = async () => {
        if (busy) return
        setError('')
        if (step === TOTAL_STEPS) {
            await finish(exitTo)
            return
        }
        setBusy(true)
        try {
            await saveRef.current?.()
        } catch (saveError) {
            logError('온보딩 단계를 저장하지 못했습니다.', saveError)
            setError(saveError.response?.data?.message || SAVE_ERROR)
            setBusy(false)
            return
        }
        setBusy(false)
        if (singleStepEdit) {
            navigate(exitTo, { replace: true })
            return
        }
        goTo(step + 1, 'next')
    }

    // 기본 광원: 앞 단계는 아바타 색, 장르를 고른 뒤로는 앞의 두 장르 색
    const avatarInk = avatarColors(me.username).glow
    const [firstGenre, secondGenre] = me.preferredGenres || []
    const baseGlow = step === 1 || !firstGenre
        ? [avatarInk, firstGenre ? moodOf(firstGenre).glow : avatarInk]
        : [moodOf(firstGenre).glow, secondGenre ? moodOf(secondGenre).glow : avatarInk]
    const glow = glowOverride.step === step && glowOverride.colors ? glowOverride.colors : baseGlow
    const stepCount = [counts[1] ?? (me.preferredGenres || []).length, counts[2] ?? 0, followed.size][step - 1]
    const skipping = !singleStepEdit && stepCount === 0
    const nextLabel = singleStepEdit
        ? '저장'
        : step === TOTAL_STEPS ? (revisit ? '프로필로 돌아가기' : '시작하기') : skipping ? '건너뛰기' : '다음'

    // '나중에 하기'는 완료로 남기지 않아 다음 로그인 때 다시 안내
    const exitWithoutSaving = () => {
        setLeaveAsk(false)
        navigate(exitTo, { replace: true })
    }

    const requestLater = () => {
        if (dirtyRef.current) {
            setLeaveAsk(true)
            return
        }
        exitWithoutSaving()
    }

    return (
        <>
            <OnboardingLayout
                step={step}
                singleStep={singleStepEdit}
                onPrev={() => goTo(step - 1, 'prev')}
                onNext={handleNext}
                nextLabel={nextLabel}
                nextVariant={skipping ? 'secondary' : 'primary'}
                busy={busy}
                error={error}
                laterLabel={singleStepEdit ? '취소' : '나중에 하기'}
                onLater={requestLater}
                glow={glow}
            >
                <div key={step} className={direction === 'prev' ? 'mb-step-in-prev' : 'mb-step-in-next'}>
                    {step === 1 && (
                        <StepGenres
                            me={me}
                            updateMe={updateMe}
                            saveRef={saveRef}
                            dirtyRef={dirtyRef}
                            singleStep={singleStepEdit}
                            onCount={setGenreCount}
                            onGlow={(colors) => setGlowFor(1, colors)}
                        />
                    )}
                    {step === 2 && <StepRate me={me} onCount={setRateCount} onGlow={(colors) => setGlowFor(2, colors)} />}
                    {step === 3 && <StepFollow onFollowChange={changeFollow} />}
                    {step === 4 && <StepTour me={me} onLeave={finish} />}
                </div>
            </OnboardingLayout>

            {leaveAsk && (
                <UnsavedDialog
                    title="바꾼 내용을 저장하지 않고 나가시겠습니까?"
                    description="지금 나가면 선택한 내용이 반영되지 않습니다."
                    leaveLabel="저장하지 않고 나가기"
                    stayLabel="계속 편집"
                    onStay={() => setLeaveAsk(false)}
                    onLeave={exitWithoutSaving}
                />
            )}
        </>
    )
}
