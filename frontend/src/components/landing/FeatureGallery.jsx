import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import useCoverTone from '../../hooks/useCoverTone'
import RoundButton from '../ui/RoundButton'
import StaggerGroup from './StaggerGroup'
import VisualSkeleton from './VisualSkeleton'
import { FEATURES, featureAccent, featurePicks } from './landingData'

// 탭 그림은 고른 탭에서만 쓰므로 첫 화면 코드에서 떼어 냄
const FeatureVisual = lazy(() => import('./FeatureVisual'))

const tabId = (key) => `lv-tab-${key}`
const PANEL_ID = 'lv-feature-panel'

const reducedMotion = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function Panel({ panel, dir, picks, tracks, concert, status }) {
    return (
        <div data-dir={dir ?? undefined} className="lv-panel grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-16">
            <div className="max-w-[34rem]">
                <h3 style={{ '--i': 0 }} className="lv-st break-keep text-display-md font-extrabold leading-[1.15] tracking-[-0.035em] text-mb-text [text-wrap:balance] lg:text-display-lg">{panel.title}</h3>
                <p style={{ '--i': 1 }} className="lv-st mt-5 break-keep text-lead leading-[1.65] text-mb-text-2">{panel.text}</p>
                {/* 가입 단추는 머리·히어로·마무리에 있으므로 패널에는 그 기능 둘러보기 하나만 */}
                <div style={{ '--i': 2 }} className="lv-st mt-8">
                    <Link
                        to={panel.more.to}
                        className="lv-press inline-flex h-12 items-center rounded-full bg-mb-surface-2 px-6 text-base font-bold text-mb-text hover:bg-mb-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mb-text"
                    >
                        {panel.more.label}
                    </Link>
                </div>
            </div>
            <div data-media style={{ '--i': 1 }} className="lv-st min-w-0">
                <Suspense fallback={<VisualSkeleton />}>
                    <FeatureVisual panel={panel} picks={picks} tracks={tracks} concert={concert} status={status} />
                </Suspense>
            </div>
        </div>
    )
}

// 기능 넷을 같은 무게의 탭으로. 누를 때만 바뀌고(자동 넘김 없음), 고른 알약 색은 그림 맨 앞 곡 커버에서
export default function FeatureGallery({ tracks, concert, status = 'ready' }) {
    const [state, setState] = useState({ index: 0, dir: null })
    const [fadeRight, setFadeRight] = useState(false)
    const listRef = useRef(null)
    const tabRefs = useRef([])
    const picks = useMemo(() => featurePicks(tracks), [tracks])
    const panel = FEATURES[state.index]
    const { tone } = useCoverTone(featureAccent(panel, picks))
    const labelAt = (offset) => FEATURES[(state.index + offset + FEATURES.length) % FEATURES.length].label

    // 좁은 화면에서 탭 줄이 넘치면 오른쪽 흐림으로 더 있음을 알림
    useLayoutEffect(() => {
        const list = listRef.current
        if (!list) return undefined
        const measure = () => setFadeRight(list.scrollLeft + list.clientWidth < list.scrollWidth - 1)
        measure()
        list.addEventListener('scroll', measure, { passive: true })
        window.addEventListener('resize', measure)
        return () => {
            list.removeEventListener('scroll', measure)
            window.removeEventListener('resize', measure)
        }
    }, [])

    // 이전·다음 단추나 방향키로 고른 탭이 줄 밖이면 그 탭까지 가로로만 밀어 줌(페이지 세로 위치는 그대로)
    useEffect(() => {
        const list = listRef.current
        const tab = tabRefs.current[state.index]
        if (!list || !tab || list.scrollWidth <= list.clientWidth) return
        const left = tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2
        list.scrollTo({ left, behavior: reducedMotion() ? 'auto' : 'smooth' })
    }, [state.index])

    const select = (next, focus = false) => {
        const index = (next + FEATURES.length) % FEATURES.length
        if (index === state.index) return
        setState({ index, dir: index > state.index ? 'next' : 'prev' })
        if (focus) tabRefs.current[index]?.focus({ preventScroll: true })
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
                <StaggerGroup>
                    <h2 id="lv-features-title" style={{ '--i': 0 }} className="lv-st break-keep text-center text-display-sm font-extrabold leading-[1.15] tracking-[-0.035em] text-mb-text md:text-display-xl">
                        기록부터 공연까지,<br />한곳에서.
                    </h2>
                    <div style={{ '--i': 1 }} className="lv-st mt-10 flex justify-center md:mt-14">
                        <div
                            ref={listRef}
                            role="tablist"
                            aria-label="Wavespace 기능"
                            className={`mb-scrollbar-none relative flex max-w-full gap-1 overflow-x-auto rounded-full bg-mb-surface-2 p-1.5 ${fadeRight ? '[mask-image:linear-gradient(to_right,#000_calc(100%-32px),transparent)]' : ''}`}
                        >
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
                                        className="lv-pill inline-flex h-12 shrink-0 items-center gap-2 rounded-full px-4 text-body font-bold text-mb-text-2 hover:bg-mb-surface-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-mb-text aria-selected:hover:bg-[var(--lv-bg)] sm:px-5 sm:text-base md:px-6 md:text-lead"
                                    >
                                        {/* 휴대폰은 네 탭이 한 줄에 들어가도록 아이콘 없이 이름만 */}
                                        <Icon aria-hidden="true" className="hidden size-[18px] sm:block" strokeWidth={2.25} />
                                        {item.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                </StaggerGroup>
                {/* 패널은 따로 관찰. 탭을 바꿔 다시 그린 패널은 이미 보인 묶음 안이라 등장 없이 방향 전환만 */}
                <StaggerGroup className="mt-10 md:mt-14">
                    <div id={PANEL_ID} role="tabpanel" aria-labelledby={tabId(panel.key)}>
                        <Panel key={panel.key} panel={panel} dir={state.dir} picks={picks} tracks={tracks} concert={concert} status={status} />
                    </div>
                    <div style={{ '--i': 3 }} className="lv-st mt-8 flex justify-end gap-2">
                        <RoundButton label={`이전 기능: ${labelAt(-1)}`} onClick={() => select(state.index - 1)} className="size-11">
                            <ChevronLeft aria-hidden="true" />
                        </RoundButton>
                        <RoundButton label={`다음 기능: ${labelAt(1)}`} onClick={() => select(state.index + 1)} className="size-11">
                            <ChevronRight aria-hidden="true" />
                        </RoundButton>
                    </div>
                </StaggerGroup>
            </div>
        </section>
    )
}
