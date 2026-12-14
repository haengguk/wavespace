import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, Pause, Play } from 'lucide-react'
import { usePlayer } from '../../context/playerState'
import useCoverTone from '../../hooks/useCoverTone'
import NowPlayingBars from '../ui/NowPlayingBars'
import LandingCover from './LandingCover'
import { subjectLine, toQueueItem } from './landingData'
import useScrollProgress from './useScrollProgress'
import { stageOffsets, stageTracks } from './landingData'

// 커버 한 장 = 미리듣기 단추. 스크롤 배치는 바깥 칸(.lv-stage-slot), 올림·눌림은 안쪽 단추가 맡아 두 변형이 겹치지 않음
function StageCover({ track, offset, selected, playing, onPick }) {
    const distance = Math.abs(offset)
    return (
        <div
            className="lv-stage-slot"
            data-far={distance >= 4 || undefined}
            // 고른 커버는 가운데 커버에 가리지 않도록 맨 앞
            style={{ '--i': offset, '--a': distance, zIndex: selected ? 30 : 20 - distance }}
        >
            <button
                type="button"
                onClick={() => onPick(track)}
                aria-pressed={selected}
                aria-label={selected && playing ? `${subjectLine(track)} 일시정지` : `${subjectLine(track)} 30초 미리듣기`}
                className="lv-stage-btn group relative block h-full w-full rounded-[14px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mb-text"
            >
                <LandingCover src={track.cover} px={600} eager={distance <= 2} className="lv-stage-cover" />
                <span
                    aria-hidden="true"
                    className="lv-stage-play absolute bottom-3 right-3 inline-flex size-11 items-center justify-center rounded-full bg-white text-mb-text shadow-[0_6px_16px_-6px_rgba(0,0,0,0.4)]"
                >
                    {selected && playing
                        ? <Pause className="size-[18px]" fill="currentColor" strokeWidth={0} />
                        : <Play className="ml-0.5 size-[18px]" fill="currentColor" strokeWidth={0} />}
                </span>
            </button>
        </div>
    )
}

// 터치 기기에도 보이는 재생 안내. 고르기 전에는 누르는 법, 고른 뒤에는 지금 곡과 재생 상태
function NowLine({ track, playing, onToggle }) {
    if (!track) {
        return (
            <p className="inline-flex h-11 items-center gap-2 text-[15px] font-semibold text-mb-text-2">
                <Play aria-hidden="true" className="size-4" fill="currentColor" strokeWidth={0} />
                커버를 누르면 30초 미리듣기가 재생됩니다
            </p>
        )
    }
    return (
        <div className="inline-flex max-w-full items-center gap-3 rounded-full bg-[#f5f5f7] py-1.5 pl-1.5 pr-2">
            <LandingCover src={track.cover} px={100} className="size-9 shrink-0 rounded-full" />
            <p className="min-w-0 truncate text-[15px] font-semibold text-mb-text">
                {track.artist}
                <span className="font-medium text-mb-text-2"> · {track.title}</span>
            </p>
            {playing && <NowPlayingBars className="shrink-0 text-mb-text" />}
            <button
                type="button"
                onClick={onToggle}
                aria-label={playing ? `${subjectLine(track)} 일시정지` : `${subjectLine(track)} 다시 재생`}
                className="lv-press inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-mb-accent text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
            >
                {playing
                    ? <Pause aria-hidden="true" className="size-[18px]" fill="currentColor" strokeWidth={0} />
                    : <Play aria-hidden="true" className="ml-0.5 size-[18px]" fill="currentColor" strokeWidth={0} />}
            </button>
        </div>
    )
}

const TITLE = ['들은 음악을 기록하고,', '취향이 닮은 사람과 나누세요.']

export default function HeroStage({ tracks }) {
    const stageRef = useRef(null)
    useScrollProgress(stageRef)
    const player = usePlayer()
    const covers = useMemo(() => stageTracks(tracks), [tracks])
    const offsets = useMemo(() => stageOffsets(covers.length), [covers.length])
    const [pickedId, setPickedId] = useState(null)
    const picked = covers.find((track) => track.id === pickedId) ?? null
    const { tone } = useCoverTone(picked?.cover ?? null)
    const playing = Boolean(picked) && player.isCurrent(picked.id) && player.playing

    const pick = (track) => {
        setPickedId(track.id)
        if (!track.previewUrl) return
        if (player.isCurrent(track.id)) player.toggle()
        else player.play([toQueueItem(track)])
    }

    return (
        <section aria-labelledby="lv-hero-title" className="pt-12 md:pt-20">
            <div className="mx-auto max-w-[1200px] px-5 text-center md:px-10">
                <h1 id="lv-hero-title" className="break-keep text-[40px] font-extrabold leading-[1.12] tracking-[-0.035em] text-mb-text sm:text-[52px] lg:text-[64px]">
                    {TITLE.map((line, index) => (
                        <span key={line}>
                            {index > 0 && <br />}
                            {line}
                        </span>
                    ))}
                </h1>
                <p className="mx-auto mt-5 max-w-[36rem] break-keep text-[17px] leading-[1.6] text-[#52525b] [text-wrap:balance] md:text-[19px]">
                    30초 미리듣기로 듣고, 별점으로 남기고, 마음에 든 곡은 담아 두세요.
                </p>
                <div className="mt-8 flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-3">
                    <Link
                        to="/signup"
                        className="lv-press inline-flex h-[52px] items-center rounded-full bg-mb-accent px-7 text-[17px] font-bold text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                    >
                        무료로 시작하기
                    </Link>
                    <a
                        href="#features"
                        className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[16px] font-semibold text-mb-text transition-colors hover:bg-[#f5f5f7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-mb-text"
                    >
                        기능 둘러보기
                        <ArrowDown aria-hidden="true" className="size-4" strokeWidth={2.25} />
                    </a>
                </div>
            </div>

            <div className="relative mt-12 md:mt-16">
                <div aria-hidden="true" className="lv-glow" data-on={picked ? '' : undefined} style={{ '--lv-glow': tone.vars['--mb-cover'] }} />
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
                <div className="relative mt-2 flex justify-center px-5" aria-live="polite">
                    <NowLine track={picked} playing={playing} onToggle={() => picked && pick(picked)} />
                </div>
            </div>
        </section>
    )
}
