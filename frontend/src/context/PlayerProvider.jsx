import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PlayerContext } from './playerState'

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

// 앱 전체에서 오디오 하나만 재생. 화면을 옮겨도 재생이 이어지도록 라우트 바깥에 둠.
// iOS Safari는 사용자 동작 안에서 시작한 play()만 허용하므로 재생 시작은 모두 클릭 처리 안에서 바로 호출
export function PlayerProvider({ children }) {
    const audioRef = useRef(null)
    const queueRef = useRef([])
    const indexRef = useRef(0)
    const repeatRef = useRef(false)
    const closeTimerRef = useRef(0)
    const [queue, setQueue] = useState([])
    const [index, setIndex] = useState(0)
    const [playing, setPlaying] = useState(false)
    const [repeat, setRepeat] = useState(false)
    const [closing, setClosing] = useState(false)
    const [error, setError] = useState('')
    const [volume, setVolumeState] = useState(readVolume)
    const [muted, setMuted] = useState(false)

    const current = queue[index] || null

    const startAt = useCallback((nextQueue, nextIndex) => {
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
            if (reason?.name !== 'AbortError') setError('미리듣기를 재생하지 못했습니다.')
        })
    }, [])

    const play = useCallback((nextQueue, nextIndex = 0) => startAt(nextQueue, nextIndex), [startAt])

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
        else if (repeatRef.current && list.length) startAt(list, 0)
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
        closeTimerRef.current = window.setTimeout(() => {
            queueRef.current = []
            indexRef.current = 0
            setQueue([])
            setIndex(0)
            setClosing(false)
            setError('')
            audio?.removeAttribute('src')
            audio?.load()
        }, reduce ? 0 : EXIT_MS)
    }, [])

    useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

    useEffect(() => {
        const audio = audioRef.current
        if (!audio) return
        audio.volume = volume
        audio.muted = muted
    }, [volume, muted])

    // 하단 바 높이만큼 본문·토스트·하단 고정 막대를 올리도록 루트에 표시
    const open = queue.length > 0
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

    const value = useMemo(() => ({ current, playing, play, toggle, isCurrent }), [current, playing, play, toggle, isCurrent])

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
            {current && (
                <Suspense fallback={null}>
                    <PlayerBar
                        audioRef={audioRef}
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
