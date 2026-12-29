import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import api from '../../api/axios'
import { DIG_FAMILIARITY_ITEMS, digPickParams, feedbackBody, fetchDigSession, fetchWeeklyDig, openWeeklyDig, readDigPick, saveDigFeedback, toDigQueueItem, undoDigFeedback } from '../../api/dig'
import { useAuth } from '../../context/authState'
import { usePlayer } from '../../context/playerState'
import { loadCoverTone } from '../../hooks/useCoverTone'
import useMediaQuery from '../../hooks/useMediaQuery'
import usePreviewPrefetch from '../../hooks/usePreviewPrefetch'
import { useToast } from '../../context/toastState'
import { coverAt } from '../../utils/coverUrl'
import { withAndParticle, withObjectParticle } from '../../utils/korean'
import { logError } from '../../utils/logError'
import { notifyReviewSaved } from '../../utils/reviewEvents'
import { reviewSavedMessage } from '../../utils/reviewMessages'
import { hasReviewText } from '../../utils/reviewText'
import { singleKeysEnabled } from '../../utils/shortcuts'
import { Button, ErrorNotice } from '../ui'
import DigActions, { DigKeyHints } from './DigActions'
import DigDeck from './DigDeck'
import DigDeckStatus from './DigDeckStatus'
import DigReady from './DigReady'
import DigSummary from './DigSummary'
import { WeeklyReadyNotes, WeeklySummary } from './DigWeekly'
import { clearDigResume, digResumePath, readDigResume, readPreparedDig, saveDigResume } from './digResume'
import { afterFeedback, queueFeedback, withdrawFeedback } from './feedbackQueue'
import { weeklyItems, weeklyReadyLine, weeklyResumed } from './weeklyDig'
import { focusOnMount } from './focusOnMount'
import { SWIPE_GUIDE } from './useSwipeHint'

const ReviewDialog = lazy(() => import('../ui/ReviewDialog'))

const PREPARING_RETRY_MS = 2500
// 수집 사슬(MBID 확인·비슷한 아티스트·대표곡)이 보통 몇 초 안에 끝나므로 약 15초까지만 기다림
const PREPARING_RETRIES = 6
// 새 묶음의 첫 곡 커버 색을 기다리는 상한. 보통 수십 ms 안에 오고, 넘으면 부채꼴을 먼저 바꾸고 바탕색은 색이 오는 대로 따라감
const TONE_WAIT_MS = 120
const waitForTone = (url) => {
    let timer
    const limit = new Promise((resolve) => { timer = window.setTimeout(resolve, TONE_WAIT_MS) })
    return Promise.race([loadCoverTone(url), limit]).finally(() => window.clearTimeout(timer))
}
// 360px 화면에서도 알림이 네 줄을 넘지 않는 길이
const TOAST_TITLE_MAX = 40
// 잘린 제목은 끝소리를 알 수 없으므로 조사를 "곡"에 붙임
const toastTitle = (title) => {
    const chars = Array.from(title)
    return withObjectParticle(chars.length > TOAST_TITLE_MAX ? `${chars.slice(0, TOAST_TITLE_MAX).join('').trimEnd()}… 곡` : title)
}
// 저장에 실패한 곡은 이미 지나간 카드라 다시 시도하라는 말 대신 앞으로 어떻게 되는지 알림
const SAVE_FAILED = {
    SAVE: (title) => `${toastTitle(title)} 담지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.`,
    SKIP: (title) => `${toastTitle(title)} 넘긴 기록을 저장하지 못했습니다. 다음 디깅에 다시 나올 수 있습니다.`,
}
const undoFailedMessage = (title) => `${toastTitle(title)} 되돌리지 못했습니다. 다시 담거나 넘겨 주세요.`

// 누르고 있으면 되풀이되는 키. 한 번 눌러 여러 장이 넘어가지 않도록 첫 번째만 받음
const JUDGE_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Enter', 'z', 'Z']

const isEditableTarget = (target) => {
    if (!target || target.nodeType !== 1) return false
    if (target.isContentEditable) return true
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && target.type !== 'range'
}

const seedName = (session) => session?.seedArtist?.name
const NO_PICK = { genre: '', familiarity: '' }

// 아티스트 시드에 비슷한 아티스트 말고 같은 레이블·평가·장르로 고른 카드가 섞였는지. 국내 시드는 비슷한 아티스트가 넉넉해도 섞임
const hasFallbackCards = (session) => Boolean(seedName(session))
    && (session.cards ?? []).some((card) => card.source !== 'SIMILAR_ARTIST')

function Panel({ children, className = '' }) {
    return <section className={`mb-tile p-5 sm:p-6 ${className}`}>{children}</section>
}

// 세션 조회 → 시작 → 카드 판단 → 요약까지의 한 판. 화면과 재생은 바로 넘기고 저장은 대기열(feedbackQueue)이 순서대로 보냄.
// 끝내 저장하지 못한 곡은 카드로 돌아가지 않고 이번 판의 판단에서 빼며 곡 이름으로 알림.
// 화면이 바탕색을 맞추도록 보이는 카드와 재생 중인지를 onCardChange(card, live)로 알림(카드가 없으면 null). 시작 전은 부채꼴 맨 앞 첫 곡.
// weekly면 세션 대신 이번 주 묶음을 받아 남은 곡만 넘기고, 준비·요약 문구만 주간용. 카드·판단·재생은 같음.
// 하던 판은 digResume이 기억해, 같은 조건으로 돌아오면 다시 받지 않고 멈춘 카드부터 이어 듣는 시작 전 화면으로 엶(주간은 서버가 기억).
// 홈에서 미리 고른 내 취향 판도 같은 방식으로 다시 받지 않고 첫 곡부터.
// picker는 화면이 만든 내 취향·직접 고르기 조건 도구. 시작 전 틀 안에 두고, 조건이 바뀌어도 이 컴포넌트를 새로 만들지 않고
// 같은 자리에서 새 묶음을 받아 고른 칩의 초점이 남음
export default function DigSession({ genres = null, onCardChange, weekly = false, picker = null }) {
    const navigate = useNavigate()
    const userId = useAuth().user?.id
    const [searchParams] = useSearchParams()
    const seed = weekly ? null : searchParams.get('seed')
    const { genre: pickGenre, familiarity: pickFamiliarity } = weekly ? NO_PICK : readDigPick(searchParams)
    const player = usePlayer()
    const { play, stopHidden } = player
    const toast = useToast()
    const swipeGuide = useMediaQuery(SWIPE_GUIDE)

    // 이 조건으로 하던 판이나, 조건이 없으면 홈에서 미리 고른 판. 새로 받기로 하면(load) 비움
    const [kept, setKept] = useState(() => {
        if (weekly) return null
        const path = digResumePath({ seed, genre: pickGenre, familiarity: pickFamiliarity })
        return [readDigResume(userId), readPreparedDig(userId)]
            .find((record) => record && digResumePath(record) === path) ?? null
    })
    const [phase, setPhase] = useState(kept ? 'ready' : 'loading')
    const [error, setError] = useState('')
    const [session, setSession] = useState(kept?.session ?? null)
    const [index, setIndex] = useState(kept?.index ?? 0)
    const [judgments, setJudgments] = useState(kept?.judgments ?? [])
    // 되돌릴 수 있는 판단들. 판단({ card, action })과 그 저장 요청을 넘긴 순서대로 쌓고 맨 뒤부터 되돌림.
    // 평가는 리뷰로 남아 되돌리지 않으므로 평가하면 비움
    const [undoStack, setUndoStack] = useState([])
    const [leaving, setLeaving] = useState([])
    const [rateCard, setRateCard] = useState(null)
    const [announce, setAnnounce] = useState('')
    const [nextSession, setNextSession] = useState(null)
    const [loadKey, setLoadKey] = useState(0)
    const [prevPick, setPrevPick] = useState({ genre: pickGenre, familiarity: pickFamiliarity })
    // 실패한 화면에서 조건을 바꾸면 이전 오류 문구가 응답이 올 때까지 남지 않도록 바로 불러오는 중으로
    if (prevPick.genre !== pickGenre || prevPick.familiarity !== pickFamiliarity) {
        setPrevPick({ genre: pickGenre, familiarity: pickFamiliarity })
        setKept(null)
        if (phase === 'error') {
            setPhase('loading')
            setError('')
        }
    }
    const ratedRef = useRef(null)
    // 평가 창이 열려 있으면 알림이 창에 가리므로 닫힐 때까지 모아 둠
    const rateOpenRef = useRef(false)
    const heldErrorsRef = useRef([])
    const startedRef = useRef(false)
    const mountedRef = useRef(true)
    const groupRef = useRef(null)
    // 단축키 범위 판정용 참조 저장과 첫 마운트 초점 이동을 한 ref 콜백으로. 렌더마다 새 함수면 초점을 다시 옮기므로 useCallback으로 고정
    const attachGroup = useCallback((node) => {
        groupRef.current = node
        focusOnMount(node)
    }, [])

    useEffect(() => {
        mountedRef.current = true
        return () => { mountedRef.current = false }
    }, [])

    const cards = session?.cards ?? []
    const total = cards.length
    const finished = phase === 'playing' && total > 0 && index >= total
    const inDeck = phase === 'playing' && !finished

    // 문구·카드 근거는 받아 둔 묶음을 고른 조건 기준. 조건을 바꾼 직후 새 묶음이 오기 전까지는 주소의 조건과 다름
    const shownPick = weekly || seed ? NO_PICK : (session?.requested ?? { genre: pickGenre, familiarity: pickFamiliarity })
    const picked = Boolean(shownPick.familiarity)
    const switching = !weekly && !seed && Boolean(session?.requested)
        && (session.requested.genre !== pickGenre || session.requested.familiarity !== pickFamiliarity)

    const preview = phase === 'ready' && total > 0
    // 멈춘 판은 듣던 카드부터 보임
    const resumable = preview && index > 0
    const shownCard = inDeck || preview ? cards[index] : null
    const upcomingCover = cards[inDeck ? index + 1 : preview ? index : 0]?.song.imageUrl
    const savedCards = judgments.filter((entry) => entry.action === 'SAVE').map((entry) => entry.card)
    usePreviewPrefetch(inDeck ? String(cards[index].song.itunesTrackId) : null, inDeck ? cards[index + 1]?.previewUrl : null)

    useEffect(() => {
        onCardChange?.(shownCard, inDeck)
    }, [shownCard, inDeck, onCardChange])
    useEffect(() => () => onCardChange?.(null, false), [onCardChange])

    // 넘기는 순간 바탕색이 바로 바뀌도록 다음 카드(시작 전이면 첫 카드) 색을 미리 계산
    useEffect(() => {
        if (upcomingCover) loadCoverTone(upcomingCover)
    }, [upcomingCover])

    const playCard = useCallback((card) => {
        if (card) play([toDigQueueItem(card)], 0, { hideBar: true })
        else stopHidden()
    }, [play, stopHidden])

    // 아티스트 시드의 곡을 아직 모으는 중이면 2.5초마다 다시 물음. 끝내 모으는 중이어도 같은 레이블·장르 등으로
    // 채운 카드가 있으면 그 카드로 시작하고, 기다리는 동안 [지금 준비된 곡으로 시작]을 누르면 더 묻지 않음
    useEffect(() => {
        if (kept) return undefined
        let active = true
        let timer
        startedRef.current = false
        const params = seed ? { seed } : digPickParams({ genre: pickGenre, familiarity: pickFamiliarity })
        const fail = (loadError) => {
            if (!active) return
            logError('디깅 세션을 불러오지 못했습니다.', loadError)
            const status = loadError.response?.status
            if (status === 404 && !weekly) {
                setPhase('missing')
                return
            }
            if (loadError.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
                setPhase('unverified')
                return
            }
            setError(status === 503 ? '지금은 미리듣기를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
                : weekly ? '이번 주 디깅을 불러오지 못했습니다.'
                : '디깅할 곡을 불러오지 못했습니다.')
            setPhase('error')
        }
        // 이번 주 묶음이 없으면 탭을 연 것이 요청이라 바로 만듦. 만들기는 멱등이라 두 탭에서 동시에 열어도 하나
        if (weekly) {
            const settle = (data) => {
                if (!active) return
                if (data.status === 'NONE') {
                    setPhase('not-enough')
                    return
                }
                setSession(data)
                setPhase(data.status === 'READY' && data.cards?.length ? 'ready' : 'done')
            }
            // 방금 판단한 곡이 아직 안 들은 곡으로 오지 않도록 남은 저장이 끝난 뒤에 조회
            const cancel = afterFeedback(() => {
                fetchWeeklyDig()
                    .then((data) => {
                        if (!active) return undefined
                        if (data.status !== 'NONE') return settle(data)
                        setPhase('creating')
                        return openWeeklyDig().then(settle)
                    })
                    .catch(fail)
            })
            return () => {
                active = false
                cancel()
            }
        }
        // 조건만 바뀌면 이 컴포넌트를 새로 만들지 않으므로, 넘기던 판이 있었으면 새 묶음을 받을 때 정리
        const ask = (attempt) => fetchDigSession(params, { background: attempt > 0 })
            // 부채꼴이 바뀐 뒤 바탕색만 뒤늦게 따라오지 않도록 첫 곡 커버 색까지 계산하고 함께 보여 줌
            .then((data) => waitForTone(data.cards?.[0]?.song.imageUrl).then(() => data))
            .then((data) => {
                if (!active || startedRef.current) return
                setSession({ ...data, requested: { genre: pickGenre, familiarity: pickFamiliarity } })
                setIndex(0)
                setJudgments([])
                setUndoStack([])
                setLeaving([])
                stopHidden()
                const hasCards = Boolean(data.cards?.length)
                if (data.status === 'PREPARING' && attempt < PREPARING_RETRIES) {
                    setPhase('preparing')
                    timer = window.setTimeout(() => ask(attempt + 1), PREPARING_RETRY_MS)
                } else if (data.status === 'PREPARING') {
                    setPhase(hasCards ? 'ready' : 'preparing-stalled')
                } else {
                    setPhase(data.status === 'READY' && hasCards ? 'ready' : 'empty')
                }
            })
            .catch(fail)
        const cancel = afterFeedback(() => ask(0))
        return () => {
            active = false
            cancel()
            window.clearTimeout(timer)
        }
    }, [kept, weekly, seed, pickGenre, pickFamiliarity, loadKey, stopHidden])

    // 넘기는 동안 그때그때 기억하고, 다 넘기면 지움
    useEffect(() => {
        if (weekly || phase !== 'playing') return
        if (finished) clearDigResume()
        else saveDigResume(userId, { seed, genre: pickGenre, familiarity: pickFamiliarity, session, index, judgments })
    }, [weekly, phase, finished, userId, seed, pickGenre, pickFamiliarity, session, index, judgments])

    const load = () => {
        setKept(null)
        setPhase('loading')
        setError('')
        setLoadKey((key) => key + 1)
    }

    // 화면을 떠나면 이 화면이 하단 바 없이 틀던 곡만 정지
    useEffect(() => () => stopHidden(), [stopHidden])

    // 한 판이 끝나면 다음 판을 미리 받아 [한 번 더] 클릭 안에서 바로 첫 곡을 재생.
    // 마지막 곡들이 다음 판에 다시 나오지 않도록 남은 저장이 모두 끝난 뒤에 요청
    useEffect(() => {
        if (!finished || weekly) return undefined
        let alive = true
        const cancel = afterFeedback(() => {
            fetchDigSession(seed ? { seed } : digPickParams({ genre: pickGenre, familiarity: pickFamiliarity }), { background: true })
                .then((data) => { if (alive) setNextSession({ ...data, requested: { genre: pickGenre, familiarity: pickFamiliarity } }) })
                .catch(() => {})
        })
        return () => {
            alive = false
            cancel()
        }
    }, [finished, weekly, seed, pickGenre, pickFamiliarity])

    // 시작하면 위의 선택 도구가 빠지며 카드가 올라가므로, 시작 버튼까지 내려가 있던 스크롤을 맨 위로
    const start = (nextCards) => {
        window.scrollTo({ top: 0 })
        startedRef.current = true
        setIndex(0)
        setJudgments([])
        setUndoStack([])
        setLeaving([])
        setPhase('playing')
        playCard(nextCards[0])
        setAnnounce(`${nextCards.length}곡 디깅을 시작합니다. 첫 곡: ${nextCards[0].song.title}`)
    }

    const resume = () => {
        window.scrollTo({ top: 0 })
        startedRef.current = true
        setLeaving([])
        setPhase('playing')
        playCard(cards[index])
        setAnnounce(`${progressTotal}곡 중 ${judgedBefore + index + 1}번째 곡부터 이어 듣습니다. ${cards[index].song.title}`)
    }

    // 하던 판을 버리고 새로 받음. 아티스트에서 시작한 판은 조건 도구가 없어 내 취향으로 나가는 길
    const startOver = () => {
        clearDigResume()
        if (seed) navigate('/dig')
        else load()
    }

    // 요약 목록을 내려 [한 번 더]를 누르면 새 카드가 머리글 아래에 가리므로 맨 위로
    const again = () => {
        window.scrollTo({ top: 0 })
        // 모으는 중(PREPARING)이어도 대체 카드가 있으면 그대로 이어 감
        if (nextSession?.status !== 'EMPTY' && nextSession?.cards?.length) {
            setSession(nextSession)
            setNextSession(null)
            start(nextSession.cards)
            return
        }
        setNextSession(null)
        load()
    }

    // 요약에서 조건 선택 화면으로. 미리 받아 둔 다음 판이 있으면 그 묶음으로 바로 준비
    const backToPick = () => {
        window.scrollTo({ top: 0 })
        const fresh = nextSession?.status !== 'EMPTY' && nextSession?.cards?.length ? nextSession : null
        setNextSession(null)
        if (!fresh) {
            load()
            return
        }
        setSession(fresh)
        setIndex(0)
        setJudgments([])
        setUndoStack([])
        setPhase('ready')
        setAnnounce('조건 선택 화면으로 돌아왔습니다.')
    }

    // 화면을 떠났으면 알리지 않음
    const notifyError = (message) => {
        if (!mountedRef.current) return
        if (rateOpenRef.current) heldErrorsRef.current.push(message)
        else toast(message, { tone: 'error' })
    }

    // 스와이프로 넘기면 from에 놓은 위치·회전·속도가 담겨 떠나는 카드가 그 자리에서 이어 나감. 받아들였으면 true
    const judge = (action, from) => {
        if (phase !== 'playing' || index >= total) return false
        const card = cards[index]
        const next = cards[index + 1]
        const { itunesTrackId, title } = card.song
        const entry = { card, action }
        playCard(next)
        setLeaving((list) => [...list, { card, dir: action === 'SAVE' ? 'right' : 'left', position: index, from }])
        setJudgments((list) => [...list, entry])
        setIndex(index + 1)
        const done = action === 'SAVE' ? `${withObjectParticle(title)} 담았습니다.` : `${withObjectParticle(title)} 넘겼습니다.`
        setAnnounce(next ? `${done} 다음 곡: ${next.song.title}` : `${done} 마지막 곡이었습니다.`)
        const job = queueFeedback({
            songId: itunesTrackId,
            send: () => saveDigFeedback(itunesTrackId, feedbackBody(card, action)),
            onFail: (saveError) => {
                logError('디깅 판단을 저장하지 못했습니다.', saveError)
                if (mountedRef.current) setJudgments((list) => list.filter((item) => item !== entry))
                notifyError(SAVE_FAILED[action](title))
            },
        })
        setUndoStack((list) => [...list, { entry, job }])
        return true
    }

    const swipe = (direction, from) => judge(direction === 'right' ? 'SAVE' : 'SKIP', from)

    // 부를 때마다 한 장씩 앞으로. 화면과 재생을 먼저 돌려 클릭 안에서 재생을 시작하고, 서버에 남았을 수 있는 판단만 취소 요청을 보냄
    const undo = () => {
        if (!undoStack.length || phase !== 'playing') return
        const { entry, job } = undoStack.at(-1)
        const { itunesTrackId, title } = entry.card.song
        setJudgments((list) => list.filter((item) => item !== entry))
        setIndex(index - 1)
        setUndoStack((list) => list.slice(0, -1))
        setLeaving((list) => list.filter((item) => item.card !== entry.card))
        playCard(entry.card)
        setAnnounce(`${title} 카드로 돌아왔습니다.`)
        if (withdrawFeedback(job)) return
        queueFeedback({
            songId: itunesTrackId,
            // 보내는 중이던 저장이 그 사이 실패했으면 취소할 것이 없음
            send: () => (job.failed ? Promise.resolve() : undoDigFeedback(itunesTrackId)),
            onFail: (undoError) => {
                logError('디깅 판단을 되돌리지 못했습니다.', undoError)
                notifyError(undoFailedMessage(title))
            },
        })
    }

    const openRate = () => {
        if (phase !== 'playing' || index >= total) return
        ratedRef.current = null
        rateOpenRef.current = true
        setRateCard(cards[index])
    }

    const submitRating = async (rating, comment, listen, headline) => {
        const card = rateCard
        if (!card) return ''
        const { song } = card
        const listenFields = listen ? { listenedOn: listen.listenedOn } : {}
        try {
            await api.post('/api/reviews', {
                itunesTrackId: song.itunesTrackId,
                title: song.title,
                artist: song.artist,
                imageUrl: song.imageUrl,
                rating,
                headline,
                comment,
                ...listenFields,
            })
        } catch (submitError) {
            logError('디깅 평가를 저장하지 못했습니다.', submitError)
            return submitError.response?.data?.message || '평가를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
        notifyReviewSaved()
        ratedRef.current = { card, rating, listened: Boolean(listen), withText: hasReviewText({ headline, comment }) }
        // 리뷰가 저장됐으면 이 곡은 다음 판부터 어차피 빠지므로 판단 기록 실패는 막지 않음
        queueFeedback({
            songId: song.itunesTrackId,
            send: () => saveDigFeedback(song.itunesTrackId, feedbackBody(card, 'RATE')),
            onFail: (feedbackError) => logError('디깅 평가 기록을 남기지 못했습니다.', feedbackError),
        })
        return ''
    }

    const closeRating = () => {
        setRateCard(null)
        rateOpenRef.current = false
        heldErrorsRef.current.splice(0).forEach(notifyError)
        const rated = ratedRef.current
        ratedRef.current = null
        if (!rated) return
        const next = cards[index + 1]
        playCard(next)
        setLeaving((list) => [...list, { card: rated.card, dir: 'up', position: index }])
        setJudgments((list) => [...list, { card: rated.card, action: 'RATE', rating: rated.rating }])
        setIndex(index + 1)
        setUndoStack([])
        const noun = rated.withText ? '리뷰를' : '평가를'
        setAnnounce(next ? `${noun} 남겼습니다. 다음 곡: ${next.song.title}` : `${noun} 남겼습니다. 마지막 곡이었습니다.`)
        toast(reviewSavedMessage({ listened: rated.listened, withText: rated.withText }))
    }

    // 최신 처리 함수를 단축키 처리에서 읽도록 보관. 렌더 중에는 쓰지 않고 그린 뒤 갱신
    const handlersRef = useRef(null)
    useEffect(() => {
        handlersRef.current = { judge, openRate, undo }
    })

    const keyboardActive = phase === 'playing' && index < total && !rateCard
    useEffect(() => {
        if (!keyboardActive) return undefined
        const handleKeyDown = (event) => {
            if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
            const target = event.target
            if (isEditableTarget(target)) return
            if (document.querySelector('dialog[open]')) return
            // 초점이 문서 본문이나 디깅 카드 묶음 안(위쪽 조건 바꾸기 줄 제외)일 때만. 머리글 메뉴·링크에서 방향키로 판단이 저장되는 일 방지
            const group = groupRef.current
            const inScope = target === document.body || target === group
                || Boolean(group?.contains(target) && !target.closest('[data-dig-shortcuts="off"]'))
            if (!inScope) return
            if (event.repeat && JUDGE_KEYS.includes(event.key) && !target.closest('input[type="range"]')) {
                event.preventDefault()
                return
            }
            const onSlider = Boolean(target?.closest?.('input[type="range"], [role="slider"], [role="tab"]'))
            const handlers = handlersRef.current
            if (event.key === 'ArrowRight' && !onSlider) {
                event.preventDefault()
                handlers.judge('SAVE')
            } else if (event.key === 'ArrowLeft' && !onSlider) {
                event.preventDefault()
                handlers.judge('SKIP')
            } else if (event.key === 'ArrowUp' && !onSlider) {
                event.preventDefault()
                handlers.openRate()
            } else if ((event.key === 'z' || event.key === 'Z') && !event.shiftKey && singleKeysEnabled()) {
                event.preventDefault()
                handlers.undo()
            }
        }
        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [keyboardActive])

    const clearLeaving = useCallback((entry) => setLeaving((list) => list.filter((item) => item !== entry)), [])

    const stopPlaying = () => {
        stopHidden()
        setLeaving([])
        setPhase('ready')
        setAnnounce(weekly || seed ? '디깅을 잠시 멈췄습니다.' : '조건 선택 화면으로 돌아왔습니다.')
    }

    const seedTitle = seedName(session)
    const fallback = hasFallbackCards(session)
    const genreLabel = (Array.isArray(genres) ? genres : []).find((item) => item.code === shownPick.genre)?.label || ''
    const familiarityLabel = DIG_FAMILIARITY_ITEMS.find((item) => item.key === shownPick.familiarity)?.label || ''
    // 이번 주 묶음은 지난번에 판단한 곡 수부터 이어 셈. 미리듣기가 없는 곡은 카드가 없어 마지막 번호가 전체보다 작을 수 있음
    const judgedBefore = weekly && session ? (session.saved ?? 0) + (session.rated ?? 0) + (session.skipped ?? 0) : 0
    const progressTotal = weekly && session?.total ? session.total : total
    const progress = `${judgedBefore + index + 1} / ${progressTotal}`
    const modeLabel = weekly ? '이번 주 디깅'
        : picked ? [shownPick.genre ? genreLabel : '전체 장르', familiarityLabel].filter(Boolean).join(' · ')
        : !seedTitle ? '내 취향'
        : fallback ? `${seedTitle}에서 시작한 디깅`
        : `${withAndParticle(seedTitle)} 비슷한 아티스트`

    const pickScope = !shownPick.genre ? '모든 장르에서 ' : genreLabel ? `${genreLabel} 장르에서 ` : ''
    // "새로운 곡 12곡"처럼 겹치지 않게 친숙도 이름의 "곡"은 빼고, 곡 수와 두 줄로 갈라지지 않도록 한 덩어리로
    const readyLine = weekly ? (session ? weeklyReadyLine(session) : '')
        : picked ? <>{pickScope}<span className="whitespace-nowrap">{familiarityLabel.replace(/ 곡$/, '')} {total}곡을</span> 준비했습니다.</>
        : !seedTitle ? `오늘 디깅 ${total}곡을 준비했습니다.`
        : fallback ? `${seedTitle}에서 이어 들을 ${total}곡을 준비했습니다.`
        : `${withAndParticle(seedTitle)} 비슷한 아티스트의 ${total}곡을 준비했습니다.`
    const changePick = !weekly && !seed
    const pickerSlot = changePick ? picker : null
    const topButtonClass = "mb-tap relative inline-flex h-8 items-center rounded-md px-2 text-sm font-medium text-mb-text-2 transition-colors before:absolute before:-inset-y-1.5 before:inset-x-0 before:content-[''] hover:bg-mb-surface-2 hover:text-mb-text"

    // 카드를 넘기는 중. 위 줄은 조건과 순번, 아래는 판단 단추. 부채꼴에서 넘어올 때 한 번 흐려졌다 나타남
    const deckView = (
        <div ref={attachGroup} tabIndex={-1} role="group" aria-label="디깅 카드" className="mb-fade-in focus:outline-none">
            <div data-dig-shortcuts="off" className="mb-2 flex min-h-8 items-center justify-between gap-2 text-sm text-mb-text-2 md:mb-3">
                <DigDeckStatus modeLabel={modeLabel} untouched={index === 0} saved={savedCards} />
                <div className="flex shrink-0 items-center gap-2">
                    <span className="font-semibold tabular-nums text-mb-text">{progress}</span>
                    <button type="button" onClick={stopPlaying} className={topButtonClass}>
                        {weekly || seed ? '그만 듣기' : '조건 바꾸기'}
                    </button>
                </div>
            </div>
            <DigDeck cards={cards} index={index} leaving={leaving} onLeft={clearLeaving} onSwipe={swipe} picked={picked} weekly={weekly} />
            <DigActions
                canUndo={undoStack.length > 0}
                onSkip={() => judge('SKIP')}
                onRate={openRate}
                onSave={() => judge('SAVE')}
                onUndo={undo}
            />
        </div>
    )

    // 누를 수 없는 주 단추 대신 상태 문구. 받으면 같은 자리(48px)에 시작 단추가 들어와 줄이 밀리지 않음
    const loadingStatus = (
        <p role="status" className="flex h-12 items-center justify-center gap-2 text-body text-mb-text-2">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            곡을 불러오고 있습니다.
        </p>
    )

    let body
    if (phase === 'loading') {
        body = <DigReady loading picker={pickerSlot} action={loadingStatus} />
    } else if (phase === 'creating') {
        body = (
            <Panel>
                <div role="status">
                    <h2 className="text-section font-bold text-mb-text">이번 주 디깅을 고르고 있습니다</h2>
                    <p className="mt-1 text-body text-mb-text-2">잠시만 기다려 주세요.</p>
                </div>
                <LoaderCircle className="mt-5 h-5 w-5 animate-spin text-mb-text-2" aria-hidden="true" />
            </Panel>
        )
    } else if (phase === 'not-enough') {
        body = (
            <Panel>
                <h2 className="text-section font-bold text-mb-text">이번 주 디깅을 만들 곡이 아직 부족합니다</h2>
                <p className="mt-1 text-body text-mb-text-2">곡을 평가하거나 선호 장르를 고르면 고를 곡이 늘어납니다.</p>
                <Button to="/dig" className="mt-5 w-full">내 취향으로 디깅하기</Button>
            </Panel>
        )
    } else if (weekly && (phase === 'done' || finished)) {
        body = <WeeklySummary total={session.total} items={weeklyItems(session, judgments)} focus={finished} />
    } else if (preview) {
        body = (
            <DigReady
                songs={cards.slice(index).map((card) => card.song)}
                busy={switching}
                title={resumable ? <>{modeLabel} · <span className="whitespace-nowrap">{progress}</span></> : readyLine}
                picker={pickerSlot}
                action={switching ? loadingStatus : (
                    <>
                        <Button size="lg" onClick={resumable ? resume : () => start(cards)} className="w-full">
                            {resumable || (weekly && weeklyResumed(session)) ? '이어서 듣기' : '디깅 시작'}
                        </Button>
                        {!weekly && (resumable || (seed && kept)) && (
                            <Button size="lg" variant="secondary" onClick={startOver} className="mt-2 w-full">
                                {seed ? '내 취향으로 새로 디깅' : '새로 디깅하기'}
                            </Button>
                        )}
                    </>
                )}
                notes={(
                    <>
                        {/* 조건 도구가 펼쳐져도 시작 단추가 한 화면에 들도록 설명은 단추 아래 */}
                        <p>
                            {swipeGuide
                                ? '한 곡씩 30초 듣습니다. 카드를 왼쪽으로 밀면 넘기고, 오른쪽으로 밀면 담습니다.'
                                : '한 곡씩 30초 들으며 넘기거나, 평가하거나, 담을 수 있습니다.'}
                        </p>
                        {/* 추천은 4점 이상 준 음악의 아티스트에서 출발. 조건이나 아티스트를 고른 판은 그쪽이 기준이라 제외 */}
                        {!seed && !picked && <p>좋아하는 곡에 별점을 남길수록 디깅이 내 취향에 가까워집니다.</p>}
                        {fallback && <p>비슷한 아티스트 외에 다른 근거로 고른 곡도 함께 담았습니다. 곡마다 고른 이유가 적혀 있습니다.</p>}
                        {weekly && <WeeklyReadyNotes session={session} />}
                        <DigKeyHints className="!mt-3 !justify-start" />
                    </>
                )}
            />
        )
    } else if (phase === 'preparing' || phase === 'preparing-stalled') {
        body = (
            <Panel>
                <h2 className="text-section font-bold text-mb-text">비슷한 아티스트의 곡을 모으고 있습니다</h2>
                <p className="mt-1 text-body text-mb-text-2">
                    {phase === 'preparing'
                        ? '잠시만 기다려 주세요.'
                        : '아직 모으는 중입니다. 잠시 후 다시 들어오거나 내 취향으로 디깅해 보세요.'}
                </p>
                {phase === 'preparing'
                    ? <LoaderCircle className="mt-5 h-5 w-5 animate-spin text-mb-text-2" aria-hidden="true" />
                    : <Button to="/dig" className="mt-5 w-full">내 취향으로 디깅하기</Button>}
                {phase === 'preparing' && total > 0 && (
                    <Button variant="secondary" onClick={() => start(cards)} className="mt-5 w-full">
                        지금 준비된 {total}곡으로 시작
                    </Button>
                )}
            </Panel>
        )
    } else if (phase === 'empty' && seedTitle) {
        body = (
            <Panel>
                <h2 className="text-section font-bold text-mb-text">{seedTitle}에서 이어 들을 곡을 아직 찾지 못했습니다</h2>
                <p className="mt-1 text-body text-mb-text-2">비슷한 아티스트·같은 레이블·같은 장르에서 고를 곡이 아직 없습니다.</p>
                <Button to="/dig" className="mt-5 w-full">내 취향으로 디깅하기</Button>
            </Panel>
        )
    } else if (phase === 'empty' && picked) {
        // 선택 도구가 바로 아래에 있어 다른 조건으로 옮겨 가는 버튼은 두지 않음
        body = (
            <DigReady
                busy={switching}
                title="이 조건으로 고를 곡이 아직 없습니다"
                description="다른 장르나 친숙도를 골라 보세요."
                picker={pickerSlot}
            />
        )
    } else if (phase === 'missing') {
        body = (
            <Panel>
                <h2 className="text-section font-bold text-mb-text">이 아티스트를 찾지 못했습니다</h2>
                <Button to="/dig" className="mt-5 w-full">내 취향으로 디깅하기</Button>
            </Panel>
        )
    } else if (phase === 'empty') {
        // 직접 고르기로 옮겨 갈 수 있도록 조건 도구는 그대로 둠
        body = (
            <DigReady
                busy={switching}
                title="지금은 새로 추천할 곡이 없습니다"
                description="곡을 평가하거나 선호 장르를 고르면 추천할 곡이 늘어납니다."
                picker={pickerSlot}
                action={(
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <Button to="/songs" className="sm:flex-1">음악 찾기</Button>
                        <Button variant="secondary" to="/welcome/genres" state={{ returnTo: '/dig' }} className="sm:flex-1">선호 장르 설정</Button>
                    </div>
                )}
            />
        )
    } else if (phase === 'unverified') {
        body = (
            <Panel>
                <h2 className="text-section font-bold text-mb-text">
                    {weekly ? '이메일 인증을 마치면 이번 주 디깅을 받을 수 있습니다' : '이메일 인증을 마치면 디깅을 이용할 수 있습니다'}
                </h2>
                <Button to="/profile/edit" state={{ focus: 'email' }} className="mt-5 w-full">이메일 인증하러 가기</Button>
            </Panel>
        )
    } else if (phase === 'error') {
        body = (
            <DigReady
                description={<ErrorNotice>{error}</ErrorNotice>}
                picker={pickerSlot}
                action={<Button variant="secondary" onClick={load}>다시 시도</Button>}
            />
        )
    } else if (finished) {
        body = <DigSummary total={total} judgments={judgments} reflectsSaves={!seed} onAgain={again} onChangePick={changePick ? backToPick : null} />
    } else {
        body = deckView
    }

    return (
        <div>
            {body}
            <p className="sr-only" aria-live="polite">{announce}</p>
            {rateCard && (
                <Suspense fallback={null}>
                    <ReviewDialog
                        key={rateCard.song.itunesTrackId}
                        title="평가 남기기"
                        submitLabel="평가 등록"
                        withListen
                        target={{
                            title: rateCard.song.title,
                            sub: [rateCard.song.artist, '곡'].filter(Boolean).join(' · '),
                            cover: coverAt(rateCard.song.imageUrl, 300),
                        }}
                        onSubmit={submitRating}
                        onClose={closeRating}
                    />
                </Suspense>
            )}
        </div>
    )
}
