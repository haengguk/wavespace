import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios'
import { SITE_NAME } from '../brand'
import UnsavedDialog from '../components/content/UnsavedDialog'
import OnboardingLayout, { TOTAL_STEPS } from '../components/onboarding/OnboardingLayout'
import { CoverStage, FinishStage, FollowStage, GenreStage, RateStage, StageBody } from '../components/onboarding/OnboardingStage'
import StepFollow, { SUGGESTION_COUNT } from '../components/onboarding/StepFollow'
import StepGenres from '../components/onboarding/StepGenres'
import StepRate from '../components/onboarding/StepRate'
import StepTour from '../components/onboarding/StepTour'
import { fanCovers } from '../components/onboarding/stageTone'
import useGenreArt from '../components/onboarding/useGenreArt'
import useGenreList from '../components/onboarding/useGenreList'
import useMyRatings from '../components/onboarding/useMyRatings'
import usePopularSongs from '../components/onboarding/usePopularSongs'
import useStageTone from '../components/onboarding/useStageTone'
import { Avatar, EmptyState, Skeleton } from '../components/ui'
import { useAuth } from '../context/authState'
import { useApiData } from '../hooks/useApiData'
import { postAuthMessage, subscribeAuthMessages } from '../utils/authChannel'
import { logError } from '../utils/logError'

const STEP_TITLES = ['장르 선택', '첫 평가', '팔로우', '마무리']
// 선호 장르만 바꾸러 올 때의 주소. 온보딩을 미룬 사람도 여기로 오므로 완료 여부가 아니라 주소로 구분
const GENRES_ONLY = 'genres'
const SAVE_ERROR = '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'

const NONE = []

const coversOf = (songs) => (songs || []).map((song) => song.imageUrl).filter(Boolean)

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
    // 고른 장르 코드와 팔로우한 사람. 최근 것이 앞이고, 단계를 오가도 스테이지와 작업 영역이 같은 값을 쓰도록 여기서 보관
    const [picked, setPicked] = useState(NONE)
    const [followed, setFollowed] = useState(NONE)
    const errorRef = useRef(null)
    const direction = location.state?.dir === 'prev' ? 'prev' : 'next'

    useEffect(() => {
        let active = true
        api.get('/api/users/me')
            .then((response) => {
                if (!active) return
                setMe(response.data)
                setPicked(response.data.preferredGenres || NONE)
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

    const ready = loadState === 'ready' && step !== null
    const genreList = useGenreList(ready)
    const popular = usePopularSongs(ready)
    const ratings = useMyRatings(ready && step >= 2)
    // 추천이 비면 3단계 제목이 달라지므로, 들어간 뒤 바뀌어 보이지 않도록 앞 단계에서 미리 받음
    const suggestions = useApiData(ready && (step === 2 || step === 3) ? `/api/users/me/follow-suggestions?size=${SUGGESTION_COUNT}` : null)

    // 저장된 장르를 고른 순서대로. 1단계에서 저장하지 않고 주소로 넘어오면 저장된 것만
    const saved = me?.preferredGenres || NONE
    const myGenres = step === 1 ? picked : [...picked.filter((code) => saved.includes(code)), ...saved.filter((code) => !picked.includes(code))]
    const genresChanged = picked.length !== saved.length || saved.some((code) => !picked.includes(code))
    const art = useGenreArt(step === 1 && genreList.genres.length > 0 ? genreList.genres.map((genre) => genre.code) : myGenres)

    // 스테이지 색 후보. 이 단계에서 고른 것부터 앞 단계 순서라, 고른 것이 없거나 모두 풀면 앞 단계 색.
    // 어느 단계에서도 고른 것이 없으면 인기 곡 커버 가운데 가장 선명한 색
    const ratedCovers = step >= 2 ? coversOf(ratings.rated) : NONE
    const followedCovers = followed.flatMap((person) => coversOf(person.recentSongs))
    const popularCovers = coversOf(popular)
    const genreLeads = myGenres.map((code) => art[code]?.lead).filter(Boolean)
    const lead = useStageTone({
        covers: [...(step === 3 ? followedCovers : NONE), ...ratedCovers, ...genreLeads],
        fallbacks: popularCovers,
        ready: ready && myGenres.every((code) => art[code]?.lead !== undefined) && (step === 1 || ratings.state !== 'loading'),
        empty: myGenres.length === 0 && ratedCovers.length === 0 && !(step === 3 && followedCovers.length > 0),
    })

    const toggleGenre = useCallback((code) => setPicked((prev) => (prev.includes(code) ? prev.filter((item) => item !== code) : [code, ...prev])), [])
    const clearGenres = useCallback(() => setPicked(NONE), [])
    const changeFollow = useCallback((person, next) => setFollowed((prev) => {
        const others = prev.filter((item) => item.id !== person.id)
        return next ? [person, ...others] : others
    }), [])

    if (step === null) return <Navigate to="/welcome/1" replace />

    if (loadState === 'loading') {
        return (
            <OnboardingLayout tone={lead.tone} bar={false}>
                <div aria-busy="true"><Skeleton height={240} borderRadius={18} /></div>
            </OnboardingLayout>
        )
    }

    if (loadState === 'error') {
        return (
            <OnboardingLayout tone={lead.tone} bar={false} stageOnSmall={false}>
                <div ref={errorRef} className="mx-auto max-w-[560px]">
                    <EmptyState
                        titleAs="h1"
                        role="alert"
                        title="온보딩을 불러오지 못했습니다"
                        description="네트워크 상태를 확인하고 다시 시도해 주세요."
                        actionLabel="다시 시도"
                        onAction={() => { setLoadState('loading'); setRetryKey((key) => key + 1) }}
                    />
                </div>
            </OnboardingLayout>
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

    const saveGenres = async () => {
        if (genreList.state !== 'ready' || !genresChanged) return
        const codes = genreList.genres.map((genre) => genre.code).filter((code) => picked.includes(code))
        const response = await api.put('/api/users/me/genres', { genres: codes })
        setMe((prev) => ({ ...prev, preferredGenres: response.data.genres }))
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
            if (step === 1) await saveGenres()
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

    // 고르거나 평가하거나 팔로우한 수. 0이면 아래 단추가 '건너뛰기'
    const stepCount = [picked.length, ratings.rated.length, followed.length][step - 1]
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
        if (step === 1 && genresChanged) {
            setLeaveAsk(true)
            return
        }
        exitWithoutSaving()
    }

    const genreLabels = myGenres.map((code) => genreList.genres.find((genre) => genre.code === code)?.label).filter(Boolean)
    const genreCovers = myGenres.map((code) => [art[code]?.lead, ...(art[code]?.covers || NONE)].filter(Boolean))
    // 색을 낸 커버가 그 묶음에 있으면 부채 가운데에 두어 스테이지 색의 출처가 보이게 함
    const leadFirst = (covers) => (covers.includes(lead.url) ? [lead.url, ...covers] : covers)
    const fillers = leadFirst(popularCovers)
    const myCovers = fanCovers([leadFirst(ratedCovers), ...genreCovers].filter((group) => group.length > 0), fillers)
    const nobody = step === 3 && suggestions.state === 'ready' && followed.length === 0 && !(suggestions.data?.length > 0)

    const stages = {
        1: () => (
            <StageBody
                title={revisit || singleStepEdit
                    ? '좋아하는 장르를 골라 주세요'
                    : <><span className="block [text-wrap:balance]">{me.username}님, 환영합니다.</span> <span className="block [text-wrap:balance]">좋아하는 장르부터 골라 주세요</span></>}
                description={singleStepEdit
                    ? '고른 장르는 디깅과 음악 추천에 반영됩니다. 여러 개를 고를 수 있습니다.'
                    : '고른 장르의 곡을 다음 단계에서 먼저 보여 드립니다. 여러 개를 고를 수 있습니다.'}
            >
                <GenreStage covers={fanCovers(genreCovers, fillers)} labels={genreLabels} />
            </StageBody>
        ),
        2: () => (
            <StageBody title="좋아하는 곡부터 평가해 보세요" description="곡 아래 별을 눌러 바로 평가하고, 커버를 누르면 리뷰 글도 남길 수 있습니다.">
                <RateStage rated={ratings.rated} />
            </StageBody>
        ),
        3: () => (nobody ? (
            <StageBody title="팔로우는 나중에 해도 됩니다" description="지금은 추천할 사람이 없습니다. 활동하는 회원이 생기면 홈에서 추천해 드립니다.">
                <CoverStage covers={myCovers}>
                    {ratings.rated.length > 0 ? `지금까지 평가한 ${ratings.rated.length}곡이 취향이 닮은 사람을 찾는 바탕이 됩니다.` : '곡을 평가해 두면 취향이 닮은 사람을 찾는 바탕이 됩니다.'}
                </CoverStage>
            </StageBody>
        ) : (
            // 취향 일치는 하루 한 번 계산해 막 가입한 사람에게는 아직 없고 겹치는 장르·최근 활동 순으로 추천되므로, 제목에서 '취향이 비슷한 사람'이라 하지 않음
            <StageBody title="관심 가는 사람을 팔로우해 보세요" description="나중에 프로필이나 홈에서도 팔로우할 수 있습니다.">
                <FollowStage people={followed} covers={followed.length > 0 ? fanCovers([leadFirst(followedCovers)]) : myCovers} />
            </StageBody>
        )),
        4: () => (
            <StageBody
                badge={<Avatar name={me.username} path={me.avatarPath} size={56} />}
                title={<><span className="block [text-wrap:balance]">{me.username}님의</span> <span className="block [text-wrap:balance]">음악 공간이 준비됐습니다</span></>}
                description={genreLabels.length > 0 || ratings.rated.length > 0
                    ? '고른 장르와 평가한 곡은 디깅과 음악 추천에 반영됩니다.'
                    : '장르를 고르거나 곡을 평가하면 디깅과 음악 추천에 반영됩니다.'}
            >
                <FinishStage covers={myCovers} labels={genreLabels} rated={ratings.rated} followCount={followed.length} />
            </StageBody>
        ),
    }

    return (
        <>
            <OnboardingLayout
                step={step}
                direction={direction}
                singleStep={singleStepEdit}
                tone={lead.tone}
                stage={stages[step]()}
                centered={step !== 2}
                onPrev={() => goTo(step - 1, 'prev')}
                onNext={handleNext}
                nextLabel={nextLabel}
                nextVariant={skipping ? 'secondary' : 'primary'}
                busy={busy}
                error={error}
                laterLabel={singleStepEdit ? '취소' : '나중에 하기'}
                onLater={requestLater}
            >
                {step === 1 && (
                    <StepGenres
                        genres={genreList.genres}
                        state={genreList.state}
                        picked={picked}
                        art={art}
                        onToggle={toggleGenre}
                        onClear={clearGenres}
                        onRetry={genreList.retry}
                    />
                )}
                {step === 2 && <StepRate me={me} ratings={ratings} />}
                {step === 3 && <StepFollow suggestions={suggestions} followed={followed} hasRated={ratings.rated.length > 0} onFollowChange={changeFollow} onRateMore={() => goTo(2, 'prev')} />}
                {step === 4 && <StepTour popular={popular} onLeave={finish} />}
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
