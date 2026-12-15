import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SESSION_CLEARED_EVENT } from '../utils/authChannel'
import { IDLE_PROGRESS, PlayerContext } from './playerState'

// 재생 전까지 초기 번들에서 분리
const PlayerBar = lazy(() => import('../components/player/PlayerBar'))

const RESTART_AFTER_S = 3
const EXIT_MS = 150
const VOLUME_KEY = 'mb-player-volume'

const readVolume = () => {
    try {
        const saved = Number(localStorage.getItem(VOLUME_KEY))
        return Number.isFinite(saved) && saved > 0 && saved <= 1 ? saved : 1
    } catch {
        return 1
    }
}

const largeArtwork = (url) => (url ? url.replace(/\/\d+x\d+bb\./, '/300x300bb.') : null)

const PROGRESS_EVENTS = ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'emptied']

// 앱 전체에서 오디오 하나만 재생. 화면을 옮겨도 재생이 이어지도록 라우트 바깥에 둠.
// iOS Safari는 사용자 동작 안에서 시작한 play()만 허용하므로 재생 시작은 모두 클릭 처리 안에서 바로 호출
export function PlayerProvider({ children }) {
    const audioRef = useRef(null)
    const queueRef = useRef([])
    const indexRef = useRef(0)
    const repeatRef = useRef(false)
    const hideBarRef = useRef(false)
    const closeTimerRef = useRef(0)
    const progressRef = useRef(IDLE_PROGRESS)
    const progressListenersRef = useRef(new Set())
    const [queue, setQueue] = useState([])
    const [index, setIndex] = useState(0)
    const [playing, setPlaying] = useState(false)
    const [repeat, setRepeat] = useState(false)
    const [closing, setClosing] = useState(false)
    const [error, setError] = useState('')
    const [volume, setVolumeState] = useState(readVolume)
    const [muted, setMuted] = useState(false)
    const [hideBar, setHideBar] = useState(false)

    const current = queue[index] || null

    const startAt = useCallback((nextQueue, nextIndex, { allowPausedOnBlock = false, onBlocked } = {}) => {
        const audio = audioRef.current
        const item = nextQueue[nextIndex]
        if (!audio || !item) return
        window.clearTimeout(closeTimerRef.current)
        queueRef.current = nextQueue
        indexRef.current = nextIndex
        setQueue(nextQueue)
        setIndex(nextIndex)
        setClosing(false)
        setError('')
        audio.src = item.previewUrl
        audio.play().catch((reason) => {
            // 다른 곡을 바로 이어 누르면 앞선 재생 요청이 중단되며 AbortError가 나는 것은 정상
            if (reason?.name === 'AbortError') return
            // 하단 바 없는 재생이나 비동기 조회 뒤 자동재생 차단은 오류 대신 일시정지로 두고 재생 버튼 대기
            if (reason?.name === 'NotAllowedError' && (hideBarRef.current || allowPausedOnBlock)) {
                onBlocked?.()
                return
            }
            setError('미리듣기를 재생하지 못했습니다.')
        })
    }, [])

    // hideBar는 화면이 직접 재생 조작을 그리는 곳(디깅)용. 하단 바와 data-player 표시 없이 같은 오디오로 재생
    const play = useCallback((nextQueue, nextIndex = 0, { hideBar: hidden = false, allowPausedOnBlock = false, onBlocked } = {}) => {
        hideBarRef.current = hidden
        setHideBar(hidden)
        startAt(nextQueue, nextIndex, { allowPausedOnBlock, onBlocked })
    }, [startAt])

    const toggle = useCallback(() => {
        const audio = audioRef.current
        if (!audio || !queueRef.current.length) return
        if (audio.paused) {
            setError('')
            audio.play().catch(() => setError('미리듣기를 재생하지 못했습니다.'))
        } else {
            audio.pause()
        }
    }, [])

    const next = useCallback(() => {
        const list = queueRef.current
        if (indexRef.current < list.length - 1) startAt(list, indexRef.current + 1)
        // 하단 바 없이 재생할 때는 반복 버튼이 보이지 않으므로 반복 설정을 따르지 않음
        else if (repeatRef.current && !hideBarRef.current && list.length) startAt(list, 0)
    }, [startAt])

    // 몇 초 이상 들었으면 처음부터, 아니면 앞 곡으로 이동
    const prev = useCallback(() => {
        const audio = audioRef.current
        if (!audio) return
        if (audio.currentTime > RESTART_AFTER_S || indexRef.current === 0) {
            audio.currentTime = 0
            return
        }
        startAt(queueRef.current, indexRef.current - 1)
    }, [startAt])

    const seek = useCallback((seconds) => {
        const audio = audioRef.current
        if (audio && Number.isFinite(seconds)) audio.currentTime = seconds
    }, [])

    const toggleRepeat = useCallback(() => {
        setRepeat((value) => {
            repeatRef.current = !value
            return !value
        })
    }, [])

    const setVolume = useCallback((value) => {
        setVolumeState(value)
        setMuted(value === 0)
        try {
            if (value > 0) localStorage.setItem(VOLUME_KEY, String(value))
        } catch {
            // 저장소를 못 쓰면 이번 방문 동안만 유지
        }
    }, [])

    const toggleMute = useCallback(() => setMuted((value) => !value), [])

    const close = useCallback(() => {
        const audio = audioRef.current
        audio?.pause()
        setClosing(true)
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        window.clearTimeout(closeTimerRef.current)
        // 숨긴 막대는 퇴장 애니메이션이 없어 기다리지 않음
        closeTimerRef.current = window.setTimeout(() => {
            queueRef.current = []
            indexRef.current = 0
            hideBarRef.current = false
            setQueue([])
            setIndex(0)
            setClosing(false)
            setError('')
            setHideBar(false)
            audio?.removeAttribute('src')
            audio?.load()
        }, reduce || hideBarRef.current ? 0 : EXIT_MS)
    }, [])

    // 로그아웃·세션 만료 때 앞 사용자가 틀던 미리듣기 정지
    useEffect(() => {
        const handleCleared = () => {
            if (queueRef.current.length) close()
        }
        window.addEventListener(SESSION_CLEARED_EVENT, handleCleared)
        return () => window.removeEventListener(SESSION_CLEARED_EVENT, handleCleared)
    }, [close])

    // 화면을 떠날 때 그 화면이 하단 바 없이 틀던 곡만 정지. 다른 곳에서 시작한 하단 바 재생은 유지
    const stopHidden = useCallback(() => {
        if (hideBarRef.current && queueRef.current.length) close()
    }, [close])

    const subscribeProgress = useCallback((listener) => {
        progressListenersRef.current.add(listener)
        return () => progressListenersRef.current.delete(listener)
    }, [])

    const getProgress = useCallback(() => progressRef.current, [])

    // 재생 위치는 오디오 이벤트로 한 곳에서만 읽고, 바뀐 경우에만 구독자에게 알림
    useEffect(() => {
        const audio = audioRef.current
        if (!audio) return undefined
        const update = () => {
            const id = queueRef.current[indexRef.current]?.id ?? null
            const current = audio.currentTime || 0
            const duration = Number.isFinite(audio.duration) ? audio.duration : 0
            const last = progressRef.current
            if (last.id === id && last.current === current && last.duration === duration) return
            progressRef.current = { id, current, duration }
            progressListenersRef.current.forEach((listener) => listener())
        }
        PROGRESS_EVENTS.forEach((type) => audio.addEventListener(type, update))
        return () => PROGRESS_EVENTS.forEach((type) => audio.removeEventListener(type, update))
    }, [])

    useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

    useEffect(() => {
        const audio = audioRef.current
        if (!audio) return
        audio.volume = volume
        audio.muted = muted
    }, [volume, muted])

    // 하단 바 높이만큼 본문·토스트·하단 고정 막대를 올리도록 루트에 표시. 바를 숨긴 재생은 올리지 않음
    const open = queue.length > 0 && !hideBar
    useEffect(() => {
        const root = document.documentElement
        if (open) root.setAttribute('data-player', '')
        else root.removeAttribute('data-player')
        return () => root.removeAttribute('data-player')
    }, [open])

    // 잠금 화면·이어폰 버튼에서도 조작할 수 있도록 미디어 세션 연결
    useEffect(() => {
        if (!('mediaSession' in navigator)) return undefined
        const session = navigator.mediaSession
        if (!current) {
            session.metadata = null
            return undefined
        }
        const artwork = largeArtwork(current.cover)
        try {
            session.metadata = new window.MediaMetadata({
                title: current.title,
                artist: current.artist,
                artwork: artwork ? [{ src: artwork, sizes: '300x300', type: 'image/jpeg' }] : [],
            })
        } catch {
            // MediaMetadata를 못 만드는 브라우저는 제목 표시만 생략
        }
        const handlers = {
            play: toggle,
            pause: toggle,
            previoustrack: prev,
            nexttrack: next,
            seekto: (details) => seek(details.seekTime),
        }
        Object.entries(handlers).forEach(([action, handler]) => {
            try { session.setActionHandler(action, handler) } catch { /* 지원하지 않는 동작은 건너뜀 */ }
        })
        return () => {
            Object.keys(handlers).forEach((action) => {
                try { session.setActionHandler(action, null) } catch { /* 지원하지 않는 동작은 건너뜀 */ }
            })
        }
    }, [current, toggle, prev, next, seek])

    const currentId = current?.id ?? null
    const isCurrent = useCallback((id) => currentId !== null && currentId === String(id), [currentId])

    const value = useMemo(() => ({
        current,
        playing,
        error,
        play,
        toggle,
        seek,
        close,
        stopHidden,
        isCurrent,
        subscribeProgress,
        getProgress,
    }), [current, playing, error, play, toggle, seek, close, stopHidden, isCurrent, subscribeProgress, getProgress])

    return (
        <PlayerContext.Provider value={value}>
            {children}
            <audio
                ref={audioRef}
                preload="none"
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={next}
                onError={() => {
                    if (queueRef.current.length) setError('이 곡의 미리듣기를 불러오지 못했습니다.')
                }}
            />
            {current && !hideBar && (
                <Suspense fallback={null}>
                    <PlayerBar
                        item={current}
                        queue={queue}
                        index={index}
                        playing={playing}
                        hasNext={index < queue.length - 1 || (repeat && queue.length > 1)}
                        repeat={repeat}
                        volume={volume}
                        muted={muted}
                        error={error}
                        closing={closing}
                        onToggle={toggle}
                        onPrev={prev}
                        onNext={next}
                        onSelectIndex={(nextIndex) => startAt(queueRef.current, nextIndex)}
                        onSeek={seek}
                        onToggleRepeat={toggleRepeat}
                        onVolume={setVolume}
                        onToggleMute={toggleMute}
                        onClose={close}
                    />
                </Suspense>
            )}
        </PlayerContext.Provider>
    )
}
