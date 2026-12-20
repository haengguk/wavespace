import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, Pause, Play } from 'lucide-react'
import { usePlayer } from '../../context/playerState'
import { glideTo } from '../../utils/glideTo'
import NowPlayingBars from '../ui/NowPlayingBars'
import LandingCover from './LandingCover'
import StaggerGroup from './StaggerGroup'
import { subjectLine, toQueueItem } from './landingData'
import useGlowColor from './useGlowColor'
import useScrollProgress from './useScrollProgress'
import { stageOffsets, stageTracks } from './landingData'

// 커버 한 장 = 미리듣기 단추. 스크롤 배치는 바깥 칸(.lv-stage-slot), 올림·눌림은 안쪽 단추가 맡아 두 변형이 겹치지 않음
function StageCover({ track, offset, selected, playing, onPick }) {
    const distance = Math.abs(offset)
    const playable = Boolean(track.previewUrl)
    return (
        <div
            className="lv-stage-slot"
            data-far={distance >= 4 || undefined}
            data-center={distance === 0 || undefined}
            // 고른 커버는 가운데 커버에 가리지 않도록 맨 앞
            style={{ '--i': offset, '--a': distance, zIndex: selected ? 30 : 20 - distance }}
        >
            <button
                type="button"
                onClick={() => onPick(track)}
                // 미리듣기가 없는 곡은 눌러도 소리가 없으므로 막고 이유를 이름에 적음
                disabled={!playable}
                aria-pressed={playable ? selected : undefined}
                aria-label={!playable ? `${subjectLine(track)} (미리듣기 없음)` : selected && playing ? `${subjectLine(track)} 일시정지` : `${subjectLine(track)} 30초 미리듣기`}
                className="lv-stage-btn group relative block h-full w-full rounded-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mb-text"
            >
                {/* 가장 크게 보이는 칸이 224px이라 2배 밀도에 맞춰 450px. 가운데 커버가 첫 화면 가장 큰 그림 */}
                <LandingCover src={track.cover} px={450} priority={distance === 0} className="lv-stage-cover" />
                {playable && (
                    <span
                        aria-hidden="true"
                        className="lv-stage-play absolute bottom-3 right-3 inline-flex size-11 items-center justify-center rounded-full bg-mb-accent text-mb-accent-ink"
                    >
                        {selected && playing
                            ? <Pause className="size-[18px]" fill="currentColor" strokeWidth={0} />
                            : <Play className="ml-0.5 size-[18px]" fill="currentColor" strokeWidth={0} />}
                    </span>
                )}
            </button>
        </div>
    )
}

// 터치 기기에도 보이는 재생 안내. 고르기 전에는 누르는 법, 고른 뒤에는 지금 곡과 재생 상태
function NowLine({ track, playing, onToggle }) {
    if (!track) {
        return (
            <p className="inline-flex h-11 items-center gap-2 text-body font-semibold text-mb-text-2">
                <Play aria-hidden="true" className="size-4" fill="currentColor" strokeWidth={0} />
                커버를 누르면 30초 미리듣기가 재생됩니다
            </p>
        )
    }
    return (
        <div className="inline-flex max-w-full items-center gap-3 rounded-full bg-mb-surface-2 py-1.5 pl-1.5 pr-2">
            <LandingCover src={track.cover} px={100} className="size-9 shrink-0 rounded-full" />
            <p className="min-w-0 truncate text-body font-semibold text-mb-text">
                {track.artist}
                <span className="font-medium text-mb-text-2"> · {track.title}</span>
            </p>
            {playing && <NowPlayingBars className="shrink-0 text-mb-text" />}
            <button
                type="button"
                onClick={onToggle}
                aria-label={playing ? `${subjectLine(track)} 일시정지` : `${subjectLine(track)} 다시 재생`}
                className="lv-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-mb-accent text-mb-accent-ink hover:bg-mb-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
            >
                {playing
                    ? <Pause aria-hidden="true" className="size-[18px]" fill="currentColor" strokeWidth={0} />
                    : <Play aria-hidden="true" className="ml-0.5 size-[18px]" fill="currentColor" strokeWidth={0} />}
            </button>
        </div>
    )
}

// 휴대폰 첫 화면에서 커버가 펴진 정도. 0이면 거의 겹쳐 첫인상이 약함
const PHONE_FAN_FROM = 0.2

const TITLE = ['들은 음악을 기록하고,', '취향이 닮은 사람과 나누세요.']

// status가 empty(순위 실패·빈 응답)면 커버 무대와 재생 안내를 빼고 제목과 가입 단추만
export default function HeroStage({ tracks, status = 'ready' }) {
    const stageRef = useRef(null)
    useScrollProgress(stageRef, { phoneFrom: PHONE_FAN_FROM })
    const player = usePlayer()
    const covers = useMemo(() => stageTracks(tracks), [tracks])
    const offsets = useMemo(() => stageOffsets(covers.length), [covers.length])
    const [pickedId, setPickedId] = useState(null)
    const picked = covers.find((track) => track.id === pickedId) ?? null
    const glow = useGlowColor(picked?.cover ?? null)
    const playing = Boolean(picked) && player.isCurrent(picked.id) && player.playing

    const pick = (track) => {
        if (!track.previewUrl) return
        setPickedId(track.id)
        if (player.isCurrent(track.id)) player.toggle()
        else player.play([toQueueItem(track)])
    }

    return (
        // 첫 화면이라 스크롤을 기다리지 않고 마운트 즉시 제목 → 단추 → 커버 무대 순서로 등장
        <StaggerGroup as="section" immediate aria-labelledby="lv-hero-title" className="pt-12 md:pt-20">
            <div className="mx-auto max-w-[1200px] px-5 text-center md:px-10">
                <h1 id="lv-hero-title" data-rise style={{ '--i': 0 }} className="lv-st break-keep text-display font-extrabold leading-[1.12] tracking-[-0.035em] text-mb-text sm:text-display-xl lg:text-avg">
                    {TITLE.map((line, index) => (
                        <span key={line}>
                            {index > 0 && <br />}
                            {line}
                        </span>
                    ))}
                </h1>
                <div style={{ '--i': 1 }} className="lv-st mt-9 flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-3">
                    <Link
                        to="/signup"
                        className="lv-press inline-flex h-[52px] items-center rounded-full bg-mb-accent px-7 text-lead font-bold text-mb-accent-ink hover:bg-mb-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                    >
                        무료로 시작하기
                    </Link>
                    <Link
                        to="#features"
                        onClick={() => glideTo('features')}
                        className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-base font-semibold text-mb-text transition-colors hover:bg-mb-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                    >
                        기능 둘러보기
                        <ArrowDown aria-hidden="true" className="size-4" strokeWidth={2.25} />
                    </Link>
                </div>
            </div>

            {status !== 'empty' && (
                <div data-media style={{ '--i': 2 }} className="lv-st relative mt-12 md:mt-16">
                    <div aria-hidden="true" className="lv-glow" data-on={picked && glow ? '' : undefined} style={glow ? { '--lv-glow': glow } : undefined} />
                    <div
                        ref={stageRef}
                        role="group"
                        aria-label="지금 인기 곡 커버. 누르면 30초 미리듣기"
                        className="lv-stage relative mx-auto h-[220px] max-w-[1440px] sm:h-[280px] lg:h-[330px]"
                    >
                        {covers.map((track, index) => (
                            <StageCover
                                key={track.id}
                                track={track}
                                offset={offsets[index]}
                                selected={track.id === pickedId}
                                playing={playing}
                                onPick={pick}
                            />
                        ))}
                    </div>
                    <div className="relative mt-2 flex min-h-11 justify-center px-5" aria-live="polite">
                        {covers.length > 0 && <NowLine track={picked} playing={playing} onToggle={() => picked && pick(picked)} />}
                    </div>
                </div>
            )}
        </StaggerGroup>
    )
}
