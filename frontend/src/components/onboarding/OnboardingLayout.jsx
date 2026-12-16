import BrandLogo from '../layout/BrandLogo'
import { Button, ErrorNotice } from '../ui'
import OnboardingProgress from './OnboardingProgress'

export const TOTAL_STEPS = 6

// 하단 막대 단추. 글자가 긴 단추가 있어도 줄지 않고, 남는 폭은 진행 점이 맞춤
const BAR_BUTTON = 'shrink-0 min-w-[88px] max-[359px]:min-w-0 sm:min-w-[96px]'

// 단계 제목과 설명. 단계가 바뀌면 이 제목으로 초점 이동
export function StepHeading({ title, description, centered = false }) {
    return (
        <>
            <h1 id="onboarding-title" tabIndex={-1} className="text-headline font-bold leading-tight text-mb-text [text-wrap:balance] focus-visible:outline-none">
                {title}
            </h1>
            {description && <p className={`mt-3 max-w-[48ch] text-body leading-relaxed text-mb-text-2 ${centered ? 'mx-auto' : ''}`}>{description}</p>}
        </>
    )
}

// 2~4단계 진행 줄 오른쪽의 '건너뛰기'. 하나라도 고르거나 적으면 '다음'이 저장하므로 숨기되 아래가 밀리지 않도록 자리는 유지.
// 글자 끝이 아래 내용의 오른쪽 끝과 맞도록 단추 안쪽 여백만큼 당김
export function StepSkip({ onSkip, hidden = false }) {
    return <Button variant="ghost" size="sm" onClick={onSkip} className={`-mr-3 shrink-0 ${hidden ? 'invisible' : ''}`}>건너뛰기</Button>
}

// 단계 본문: 왼쪽에 제목·설명, 오른쪽에 콘텐츠. centered면 가운데 정렬 1열
export function StepFrame({ title, description, aside, centered = false, children }) {
    const heading = <StepHeading title={title} description={description} centered={centered} />

    if (centered) {
        return (
            <div className="mx-auto flex max-w-[560px] flex-col items-center py-8 text-center sm:py-14">
                {children}
                <div className="mt-8">{heading}</div>
            </div>
        )
    }

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
            <div className="lg:sticky lg:top-8 lg:self-start">
                {heading}
                {aside && <div className="mt-6">{aside}</div>}
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

// 전역 머리 대신 쓰는 머리. 왼쪽 로고(흐름을 벗어나지 않도록 링크 아님), 오른쪽은 '나중에 하기' 자리
export function OnboardingTopBar({ children }) {
    return (
        <header className="relative z-[1] mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-4 md:px-6">
            <BrandLogo height={28} />
            {children}
        </header>
    )
}

// 흰 바탕 뒤 위쪽 두 모서리의 흐린 광원. 단계·고른 장르·평가한 곡에 따라 색만 700ms로 바뀌고 스스로 움직이지 않음
function AmbientGlow({ glow }) {
    const [primary, secondary] = glow
    return (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <span
                className="absolute -right-32 -top-40 h-[340px] w-[340px] rounded-full opacity-[0.22] blur-3xl transition-colors duration-700 motion-reduce:transition-none md:-right-40 md:-top-48 md:h-[560px] md:w-[560px]"
                style={{ backgroundColor: primary }}
            />
            <span
                className="absolute -left-40 -top-20 h-[280px] w-[280px] rounded-full opacity-[0.15] blur-3xl transition-colors duration-700 motion-reduce:transition-none md:-left-48 md:-top-24 md:h-[440px] md:w-[440px]"
                style={{ backgroundColor: secondary }}
            />
        </div>
    )
}

// 광원이 가장 짙을 때(평가한 표지가 무채색 차콜, 22%)도 위를 지나는 보조 글자가 4.5:1을 지키도록 온보딩 안에서만 한 단계 진한 회색
const GLOW_TEXT_2 = '[--mb-text-2:color-mix(in_srgb,var(--mb-ink)_30%,var(--mb-ink-2))]'

// 저장 실패는 긴 본문 끝이 아니라 하단 고정 막대 안, '다음' 단추 바로 위에 표시.
// 막대가 오류 두 줄만큼 높아지므로 본문 아래 여백도 그만큼 늘려 마지막 내용이 막대에 가리지 않도록 방지
export default function OnboardingLayout({ step, singleStep = false, onPrev, onNext, nextLabel, busy, error, laterLabel = '나중에 하기', onLater, glow = ['#e8e8ed', '#e8e8ed'], children }) {
    return (
        <div
            className={`relative ${GLOW_TEXT_2} ${error
                ? 'pb-[calc(144px+env(safe-area-inset-bottom))] sm:pb-[calc(160px+env(safe-area-inset-bottom))]'
                : 'pb-[calc(88px+env(safe-area-inset-bottom))] sm:pb-[calc(104px+env(safe-area-inset-bottom))]'}`}
        >
            <AmbientGlow glow={glow} />
            <OnboardingTopBar>
                {!singleStep && (
                    <button
                        type="button"
                        onClick={onLater}
                        disabled={busy}
                        className="-mr-2 inline-flex h-11 items-center rounded px-2 text-sm font-semibold text-mb-text-2 hover:text-mb-text disabled:opacity-50"
                    >
                        {laterLabel}
                    </button>
                )}
            </OnboardingTopBar>
            {/* 단계가 옆에서 미끄러져 들어오는 동안 가로 스크롤 방지. 안쪽 여백까지는 보이므로 초점 고리는 잘리지 않음 */}
            <div className="relative z-[1] mx-auto max-w-[1120px] overflow-x-clip px-4 pt-6 md:px-6 md:pt-10">
                {children}
            </div>

            {/* data-scroll-inset: 초점이 고정 막대 밑에 가려지지 않도록 그 높이만큼 스크롤 여백 추가(index.css) */}
            <div
                data-scroll-inset="onboarding-bar"
                data-error={error ? '' : undefined}
                className="fixed inset-x-0 bottom-[var(--mb-player-h)] z-[46] border-t border-mb-border bg-mb-surface pb-[var(--mb-onboarding-pb)]"
            >
                {error && (
                    <div className="mx-auto max-w-[1120px] px-4 pt-3 md:px-6">
                        <ErrorNotice>{error}</ErrorNotice>
                    </div>
                )}
                <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-2 px-4 sm:h-[72px] md:px-6">
                    {singleStep ? (
                        <Button variant="secondary" onClick={onLater} disabled={busy} className={BAR_BUTTON}>
                            취소
                        </Button>
                    ) : (
                        <Button
                            variant="secondary"
                            onClick={onPrev}
                            disabled={busy}
                            className={`${BAR_BUTTON} ${step === 1 ? 'invisible' : ''}`}
                        >
                            이전
                        </Button>
                    )}
                    {!singleStep && <OnboardingProgress step={step} total={TOTAL_STEPS} />}
                    <Button onClick={onNext} loading={busy} className={BAR_BUTTON}>
                        {nextLabel}
                    </Button>
                </div>
            </div>
        </div>
    )
}
