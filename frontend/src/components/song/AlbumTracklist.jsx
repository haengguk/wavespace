import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, Pause, Play } from 'lucide-react'
import { toPreviewQueue, usePlayer } from '../../context/playerState'
import useHeightGlide from '../../hooks/useHeightGlide'
import { Button, PreviewCredit, TrackRow } from '../ui'

// 1~2곡을 숨기려고 단추를 다는 일 방지
const FOLD_FROM = 11
const VISIBLE_ROWS = 8

// 디스크별로 묶고, 접힘 기준을 정하도록 디스크를 넘어 이어지는 순번을 붙임
const groupByDisc = (tracks) => {
    const discs = new Map()
    tracks.forEach((track) => {
        const disc = track.discNumber || 1
        discs.set(disc, [...(discs.get(disc) || []), track])
    })
    let order = 0
    return [...discs.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([disc, discTracks]) => [disc, discTracks.map((track) => ({ track, order: order++ }))])
}

const isSameTrack = (track, trackId) => trackId != null && String(track.itunesTrackId) === String(trackId)

// 앨범 수록곡 카드. 디스크가 둘 이상이면 소제목으로 나누고, currentTrackId의 곡은 현재 곡으로 표시
// compact: 사이드바용 좁은 목록. 재생 시간을 빼고 제목을 작게
// 미리듣기가 있는 곡은 행마다 재생 단추, 제목 옆 '전체 듣기'는 앨범 처음부터 이어 듣기
// collapsible: 11곡 이상이면 8행까지만 쓰고 9번째 줄을 안개로 흐려 접음. 흐린 줄부터는 inert로 Tab 이동 제외.
// 현재 곡이 접히는 줄에 있으면 처음부터 펼침. 다른 곡으로 옮길 때 다시 정하려면 부모가 key로 새로 마운트
export default function AlbumTracklist({ tracks, currentTrackId, cover, compact = false, collapsible = false, heading = '수록곡', className = '' }) {
    const discs = useMemo(() => groupByDisc(tracks), [tracks])
    const queue = useMemo(() => toPreviewQueue(tracks, { cover }), [tracks, cover])
    const player = usePlayer()
    // 한 화면에 두 번 그려질 수 있어 제목 id 중복 방지
    const headingId = useId()
    const listId = useId()
    const sectionRef = useRef(null)
    const listRef = useRef(null)
    const cutoffRef = useRef(null)
    const { glide, stop } = useHeightGlide(listRef)

    const foldable = collapsible && tracks.length >= FOLD_FROM
    // expanded는 단추 상태, clipped는 높이 제한. 접히는 전환이 끝난 뒤에야 높이 제한 복귀
    const [expanded, setExpanded] = useState(() => discs.some(([, discTracks]) => discTracks.some(({ track, order }) => (
        order >= VISIBLE_ROWS && isSameTrack(track, currentTrackId)
    ))))
    const [clipped, setClipped] = useState(!expanded)
    const [foldHeight, setFoldHeight] = useState(null)
    const hiding = foldable && !expanded

    // 안개는 쓸 수 있는 마지막 줄 바로 다음 줄(48px)만 덮음. 디스크 소제목이 섞여도 맞도록 그 줄의 실제 아래 끝으로 측정
    useLayoutEffect(() => {
        const list = listRef.current
        const cutoff = cutoffRef.current
        if (!foldable || !list || !cutoff) return undefined
        const measure = () => setFoldHeight(cutoff.offsetTop + cutoff.offsetHeight)
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(list)
        observer.observe(cutoff)
        return () => observer.disconnect()
    }, [foldable, discs])

    const queueLoaded = queue.some((item) => player.isCurrent(item.id))
    const queuePlaying = queueLoaded && player.playing

    const playTrack = (track) => {
        if (player.isCurrent(track.itunesTrackId)) {
            player.toggle()
            return
        }
        const index = queue.findIndex((item) => item.id === String(track.itunesTrackId))
        if (index >= 0) player.play(queue, index)
    }

    const playAll = () => {
        if (queueLoaded) player.toggle()
        else player.play(queue, 0)
    }

    const toggleFold = () => {
        const list = listRef.current
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const from = list.getBoundingClientRect().height
        stop()

        if (!expanded) {
            flushSync(() => { setExpanded(true); setClipped(false) })
            if (!reduce) glide(from, list.scrollHeight)
            return
        }

        setExpanded(false)
        // 아래쪽 '접기'를 누른 뒤 카드가 화면 위로 사라져 엉뚱한 곳에 남지 않도록 머리를 화면 안으로
        const section = sectionRef.current
        if (section.getBoundingClientRect().top < parseFloat(getComputedStyle(section).scrollMarginTop || '0')) {
            section.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' })
        }
        if (reduce) {
            setClipped(true)
            return
        }
        glide(from, foldHeight ?? from, { onDone: () => setClipped(true), collapse: true })
    }

    const folded = foldable && clipped && foldHeight != null

    return (
        <section ref={sectionRef} aria-labelledby={headingId} className={`scroll-mt-20 ${className}`}>
            <div className={`flex items-center justify-between gap-3 ${compact ? 'mb-3' : 'mb-4'}`}>
                {/* 본문 섹션 제목(SectionHeader)과 같은 단계. 좁은 옆 칸만 한 단계 작게 */}
                <h2 id={headingId} className={`min-w-0 ${compact ? 'text-lg font-semibold' : 'text-headline-sm font-bold tracking-[-0.02em] text-mb-text'}`}>{heading}</h2>
                {queue.length > 0 && (
                    // 36px 단추가 줄 높이를 키워 옆 칸 '정보' 제목과 어긋나지 않도록 위아래를 4px씩 겹침
                    <Button variant="ghost" size="sm" onClick={playAll} className="-my-1 -mr-3 shrink-0">
                        {queuePlaying
                            ? <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                            : <Play className="h-4 w-4 fill-current" aria-hidden="true" />}
                        {queuePlaying ? '일시정지' : '전체 듣기'}
                    </Button>
                )}
            </div>
            {/* 줄 목록은 타일 대신 흰 바탕 + 헤어라인 줄 */}
            <div className="overflow-hidden border-y border-mb-border">
                <div
                    id={listId}
                    ref={listRef}
                    className={`relative divide-y divide-mb-border ${folded ? 'overflow-hidden' : ''} ${hiding ? 'mb-fog-bottom' : ''}`}
                    style={folded ? { maxHeight: foldHeight } : undefined}
                >
                    {discs.map(([disc, discTracks]) => (
                        <div key={disc} className="divide-y divide-mb-border">
                            {discs.length > 1 && (
                                <h3 className="bg-mb-surface-2 px-4 py-2 text-sm font-semibold text-mb-text-2">디스크 {disc}</h3>
                            )}
                            {discTracks.map(({ track, order }) => {
                                const current = isSameTrack(track, currentTrackId)
                                const loaded = player.isCurrent(track.itunesTrackId)
                                return (
                                    <div
                                        key={track.itunesTrackId}
                                        ref={order === VISIBLE_ROWS ? cutoffRef : undefined}
                                        inert={hiding && order >= VISIBLE_ROWS}
                                    >
                                        <TrackRow
                                            index={track.trackNumber}
                                            to={current ? undefined : `/songs/${track.itunesTrackId}`}
                                            current={current}
                                            compact={compact}
                                            title={track.title}
                                            durationMs={track.durationMs}
                                            averageRating={track.averageRating}
                                            reviewCount={track.reviewCount}
                                            previewUrl={track.previewUrl}
                                            loaded={loaded}
                                            playing={loaded && player.playing}
                                            onPreview={queue.length > 0 ? () => playTrack(track) : undefined}
                                        />
                                    </div>
                                )
                            })}
                        </div>
                    ))}
                </div>
                {foldable && (
                    // 접힌 동안은 안개 영역(48px) 전체도 누를 수 있게 단추 판정 영역을 위로 확장
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={listId}
                        onClick={toggleFold}
                        className={`relative z-20 flex h-11 w-full items-center justify-center gap-1 text-sm font-semibold text-mb-accent-text hover:bg-mb-surface-2 focus-visible:outline-offset-[-2px] ${expanded ? 'border-t border-mb-border' : "before:absolute before:inset-x-0 before:bottom-full before:h-12 before:content-['']"}`}
                    >
                        {expanded ? '접기' : `${tracks.length}곡 모두 보기`}
                        <ChevronDown className="mb-chevron-flip h-4 w-4" data-flipped={expanded || undefined} aria-hidden="true" />
                    </button>
                )}
            </div>
            {queue.length > 0 && <PreviewCredit className="mt-2 block text-right" />}
        </section>
    )
}
