import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, LoaderCircle, Play } from 'lucide-react'
import { ErrorNotice } from '../ui'

// 차단 프로그램이 iframe만 막으면 오류 신호 없이 멈추므로 이 시간 안에 준비되지 않으면 실패로 봄
const LOAD_LIMIT_MS = 15000
// 없는 썸네일은 404와 함께 120px 회색 그림이 옴
const MISSING_THUMB_WIDTH = 120

// 플레이어 스크립트는 한 번 실패하면 라이브러리가 다시 받지 않아, 새로고침 전까지는 기다리지 않고 바로 안내
let scriptBlocked = false

// 곡에 연결된 YouTube 영상. 누르기 전에는 썸네일만 받고, 누르면 플레이어를 불러와 재생.
// 불러오지 못하거나 다른 곳에서 재생할 수 없는 영상이면 이유와 YouTube 링크로 대신함
export default function SongVideo({ videoId, title }) {
    const [phase, setPhase] = useState('idle')
    const [Player, setPlayer] = useState(null)
    const [thumbFailed, setThumbFailed] = useState(false)
    const frameRef = useRef(null)
    const linkRef = useRef(null)
    const refocusRef = useRef(false)

    const fail = useCallback(() => {
        refocusRef.current = Boolean(frameRef.current?.contains(document.activeElement))
        setPhase('failed')
    }, [])

    useEffect(() => {
        if (phase !== 'loading') return undefined
        const timer = setTimeout(fail, LOAD_LIMIT_MS)
        return () => clearTimeout(timer)
    }, [phase, fail])

    // 초점이 있던 재생 단추나 플레이어가 사라지므로 안내 링크로 옮김
    useEffect(() => {
        if (phase === 'failed' && refocusRef.current) linkRef.current?.focus()
    }, [phase])

    const start = async () => {
        if (phase !== 'idle') return
        if (scriptBlocked) {
            fail()
            return
        }
        setPhase('loading')
        try {
            const loaded = await import('react-youtube')
            setPlayer(() => loaded.default)
        } catch {
            fail()
        }
    }

    const handleReady = (event) => {
        if (frameRef.current?.contains(document.activeElement)) event.target.getIframe?.()?.focus()
        setPhase('ready')
        event.target.playVideo?.()
    }

    // 플레이어가 알린 오류에는 번호(data)가 있고, 스크립트를 받지 못한 오류에는 없음
    const handleError = (event) => {
        if (event?.data === undefined) scriptBlocked = true
        fail()
    }

    if (phase === 'failed') {
        return (
            <div className="mb-tile flex aspect-video max-w-3xl flex-col items-center justify-center gap-3 p-5 text-center">
                <ErrorNotice>영상을 불러오지 못했습니다.</ErrorNotice>
                <a
                    ref={linkRef}
                    href={`https://www.youtube.com/watch?v=${videoId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mb-ext inline-flex h-11 items-center gap-1 rounded-full bg-mb-surface-2 px-[22px] text-title font-semibold text-mb-text hover:bg-mb-surface-3"
                >
                    YouTube에서 보기
                    <ArrowUpRight className="mb-ext-arrow h-4 w-4" aria-hidden="true" />
                    <span className="sr-only">(새 창)</span>
                </a>
            </div>
        )
    }

    return (
        <div ref={frameRef} className="mb-tile relative aspect-video max-w-3xl overflow-hidden">
            {Player && (
                <Player
                    videoId={videoId}
                    title={`${title} 영상`}
                    className="absolute inset-0"
                    iframeClassName="h-full w-full"
                    opts={{
                        width: '100%',
                        height: '100%',
                        playerVars: { autoplay: 1, modestbranding: 1, rel: 0 },
                    }}
                    onReady={handleReady}
                    onError={handleError}
                />
            )}
            {phase !== 'ready' && (
                <button
                    type="button"
                    onClick={start}
                    aria-busy={phase === 'loading' || undefined}
                    aria-label={phase === 'loading' ? `${title} 영상 불러오는 중` : `${title} 영상 재생`}
                    className="group absolute inset-0 flex items-center justify-center rounded-[18px] focus-visible:outline-offset-[-4px]"
                >
                    {!thumbFailed && (
                        <img
                            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            onError={() => setThumbFailed(true)}
                            onLoad={(event) => { if (event.currentTarget.naturalWidth <= MISSING_THUMB_WIDTH) setThumbFailed(true) }}
                            className="absolute inset-0 h-full w-full object-cover"
                        />
                    )}
                    <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-black/75 text-white transition-colors group-hover:bg-black">
                        {phase === 'loading'
                            ? <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" />
                            : <Play className="ml-0.5 h-6 w-6 fill-current" aria-hidden="true" />}
                    </span>
                </button>
            )}
        </div>
    )
}
