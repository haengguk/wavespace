import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import useCoverTone from '../../hooks/useCoverTone'
import RoundButton from '../ui/RoundButton'
import FeatureVisual from './FeatureVisual'
import Reveal from './Reveal'
import { FEATURES, accentInk } from './landingData'

const tabId = (key) => `lv-tab-${key}`
const PANEL_ID = 'lv-feature-panel'

function Panel({ panel, dir, tracks, concert, ink }) {
    const [first, ...rest] = panel.lines
    return (
        <div data-dir={dir ?? undefined} className="lv-panel">
            <div className="grid grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[32px] bg-[#f5f5f7] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center">
                <div className="px-7 pb-8 pt-10 md:py-16 md:pl-14 md:pr-4 lg:pl-16">
                    <h3 className="break-keep text-[36px] font-extrabold leading-[1.12] tracking-[-0.035em] text-[#6e6e73] lg:text-[52px]">
                        <span style={{ color: ink }}>{first}</span>
                        {rest.map((line) => (
                            <span key={line}>
                                <br />
                                {line}
                            </span>
                        ))}
                    </h3>
                    <div className="mt-8 flex flex-wrap gap-2">
                        <Link
                            to="/signup"
                            className="lv-press inline-flex h-12 items-center rounded-full bg-mb-accent px-6 text-[16px] font-bold text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                        >
                            시작하기
                        </Link>
                        <Link
                            to={panel.more.to}
                            className="lv-press inline-flex h-12 items-center rounded-full bg-[#e8e8ed] px-6 text-[16px] font-bold text-mb-text hover:bg-[#dcdce1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                        >
                            {panel.more.label}
                        </Link>
                    </div>
                </div>
                <FeatureVisual panel={panel} tracks={tracks} concert={concert} />
            </div>
            <ul className="mt-4 grid gap-3 md:grid-cols-3 md:gap-4">
                {panel.facts.map((fact) => {
                    const Icon = fact.icon
                    return (
                        <li key={fact.text} className="lv-fact flex flex-col gap-5 rounded-[24px] bg-[var(--lv-bg)] p-7 text-[var(--lv-ink)] md:min-h-[188px] md:justify-between">
                            <Icon aria-hidden="true" strokeWidth={1.75} />
                            <p className="break-keep text-[18px] font-bold leading-[1.45] tracking-[-0.01em]">{fact.text}</p>
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

// 애플 광고 제품 탭처럼 기능 넷을 같은 무게로. 탭은 누를 때만 바뀌고(자동 넘김 없음), 색은 패널마다 정한 곡 커버에서
export default function FeatureGallery({ tracks, concert }) {
    const [state, setState] = useState({ index: 0, dir: null })
    const tabRefs = useRef([])
    const panel = FEATURES[state.index]
    const { tone } = useCoverTone(panel.accent)
    const labelAt = (offset) => FEATURES[(state.index + offset + FEATURES.length) % FEATURES.length].label

    const select = (next, focus = false) => {
        const index = (next + FEATURES.length) % FEATURES.length
        if (index === state.index) return
        setState({ index, dir: index > state.index ? 'next' : 'prev' })
        if (focus) tabRefs.current[index]?.focus()
    }

    const onTabKey = (event, index) => {
        const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: FEATURES.length - 1 }[event.key]
        if (target === undefined) return
        event.preventDefault()
        select(target, true)
    }

    return (
        <section id="features" aria-labelledby="lv-features-title" className="lv-toned scroll-mt-16 px-5 pb-24 md:px-10 md:pb-36" style={tone.vars}>
            <div className="mx-auto max-w-[1200px]">
                <Reveal as="h2" id="lv-features-title" className="break-keep text-center text-[34px] font-extrabold leading-[1.15] tracking-[-0.035em] text-mb-text md:text-[56px]">
                    기록부터 공연까지,<br />한곳에서.
                </Reveal>
                <div className="mt-10 flex justify-center md:mt-14">
                    <div role="tablist" aria-label="Wavespace 기능" className="mb-scrollbar-none flex max-w-full gap-1 overflow-x-auto rounded-full bg-[#f5f5f7] p-1.5">
                        {FEATURES.map((item, index) => {
                            const Icon = item.icon
                            const selected = index === state.index
                            return (
                                <button
                                    key={item.key}
                                    ref={(node) => { tabRefs.current[index] = node }}
                                    type="button"
                                    role="tab"
                                    id={tabId(item.key)}
                                    aria-selected={selected}
                                    aria-controls={PANEL_ID}
                                    tabIndex={selected ? 0 : -1}
                                    onClick={() => select(index)}
                                    onKeyDown={(event) => onTabKey(event, index)}
                                    className="lv-pill inline-flex h-12 shrink-0 items-center gap-2 rounded-full px-5 text-[16px] font-bold text-[#424245] hover:bg-[#e8e8ed] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mb-text aria-selected:hover:bg-[var(--lv-bg)] md:px-6 md:text-[17px]"
                                >
                                    <Icon aria-hidden="true" className="size-[18px]" strokeWidth={2.25} />
                                    {item.label}
                                </button>
                            )
                        })}
                    </div>
                </div>
                <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(panel.key)} className="mt-6 md:mt-8">
                    <Panel key={panel.key} panel={panel} dir={state.dir} tracks={tracks} concert={concert} ink={accentInk(tone.cover)} />
                </div>
                <div className="mt-6 flex items-center justify-between gap-4">
                    <p className="text-[14px] text-mb-text-2">커뮤니티 글의 글쓴이와 문구는 예시입니다.</p>
                    <div className="flex shrink-0 gap-2">
                        <RoundButton label={`이전 기능: ${labelAt(-1)}`} onClick={() => select(state.index - 1)} className="size-11">
                            <ChevronLeft aria-hidden="true" />
                        </RoundButton>
                        <RoundButton label={`다음 기능: ${labelAt(1)}`} onClick={() => select(state.index + 1)} className="size-11">
                            <ChevronRight aria-hidden="true" />
                        </RoundButton>
                    </div>
                </div>
            </div>
        </section>
    )
}
