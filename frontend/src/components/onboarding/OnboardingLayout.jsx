import { useLayoutEffect, useRef } from 'react'
import BrandLogo from '../layout/BrandLogo'
import { coverBarStyle } from '../layout/coverHeadStore'
import { Button, ErrorNotice } from '../ui'
import OnboardingProgress from './OnboardingProgress'

export const TOTAL_STEPS = 4

// 하단 막대 단추. 글자가 긴 단추가 있어도 줄지 않고, 남는 폭은 진행 점이 맞춤.
// 오른쪽 단추는 '건너뛰기'와 '다음'이 오갈 때 진행 점이 움직이지 않도록 늘 같은 폭
const NEXT_BUTTON = 'shrink-0 min-w-[96px]'
const BAR_BUTTON = `${NEXT_BUTTON} max-[359px]:min-w-0`

// 작업 영역 안쪽 폭. 본문과 하단 막대가 같은 줄에 맞음
const COLUMN = 'mx-auto w-full px-4 md:px-6 lg:px-[var(--mb-onboarding-gutter)]'

// 화면 전체 틀. 1024px부터 왼쪽은 커버 색 스테이지, 오른쪽은 작업 영역이고 그 안에서만 스크롤. 좁으면 로고 줄 → 스테이지 → 본문 순서.
// 스테이지 면은 단계마다 새로 그리는 묶음(key=step) 밖에 두어 단계를 넘겨도 색 전환이 이어지고 패널이 미끄러지지 않음.
// stage가 없으면(불러오는 중·오류) 로고만 있는 빈 스테이지, bar=false면 하단 막대도 없음.
// 마지막 단계는 '시작하기'와 하는 일이 같으므로 '나중에 하기'를 두지 않음. 선호 장르만 바꿀 때(singleStep)는 같은 자리가 '취소'
export default function OnboardingLayout({
    step = 1, direction = 'next', singleStep = false, tone, stage = null, stageOnSmall = true, centered = true, bar = true,
    onPrev, onNext, nextLabel, nextVariant = 'primary', busy, error, laterLabel = '나중에 하기', onLater, children,
}) {
    const scrollerRef = useRef(null)
    const enter = direction === 'prev' ? 'mb-step-in-prev' : 'mb-step-in-next'

    // 화면 스크롤은 ScrollManager가 맡고, 작업 영역 안쪽 스크롤은 여기서 맨 위로
    useLayoutEffect(() => {
        if (scrollerRef.current) scrollerRef.current.scrollTop = 0
    }, [step])

    // 좁은 화면에서는 고정 막대 높이만큼 본문 아래 여백. 저장 오류 두 줄로 막대가 높아지면 여백도 그만큼 늘림
    const barSpace = !bar ? 'pb-10 lg:pb-0' : error
        ? 'pb-[calc(144px+env(safe-area-inset-bottom))] sm:pb-[calc(160px+env(safe-area-inset-bottom))] lg:pb-0'
        : 'pb-[calc(88px+env(safe-area-inset-bottom))] sm:pb-[calc(104px+env(safe-area-inset-bottom))] lg:pb-0'

    return (
        <div data-onboarding-frame className={`mb-onboarding-frame ${barSpace}`}>
            <header className="flex h-16 items-center justify-between gap-4 px-4 md:px-6 lg:col-start-2 lg:row-start-1 lg:justify-end lg:px-[var(--mb-onboarding-gutter)]">
                <BrandLogo height={28} className="lg:hidden" />
                {bar && step < TOTAL_STEPS && (
                    <button
                        type="button"
                        onClick={onLater}
                        disabled={busy}
                        className="-mr-2 inline-flex h-11 items-center rounded px-2 text-sm font-semibold text-mb-text-2 hover:text-mb-text disabled:opacity-50"
                    >
                        {laterLabel}
                    </button>
                )}
            </header>

            <div
                data-tone={tone.tone}
                style={{ ...tone.vars, '--mb-logo-filter': coverBarStyle(tone)['--mb-logo-filter'] }}
                className={`mb-stage mx-4 md:mx-6 lg:my-4 lg:ml-4 lg:mr-0 lg:col-start-1 lg:row-span-3 lg:row-start-1 ${stageOnSmall ? '' : 'max-lg:hidden'} ${stage ? '' : 'max-lg:min-h-[196px]'}`}
            >
                <div className="flex flex-col lg:min-h-full">
                    <BrandLogo height={28} className="hidden lg:flex" />
                    {stage && <div key={step} className={`flex flex-1 flex-col ${enter}`}>{stage}</div>}
                </div>
            </div>

            <div ref={scrollerRef} className="overflow-x-clip lg:col-start-2 lg:row-start-2 lg:overflow-y-auto lg:overflow-x-hidden lg:scroll-py-4">
                <div className={`${COLUMN} flex min-h-full flex-col pt-5 lg:py-4 ${centered ? 'lg:justify-center' : ''}`}>
                    {/* 단계가 옆에서 미끄러져 들어오는 동안 가로 스크롤 방지는 바깥 칸이 맡음 */}
                    <div key={step} className={enter}>{children}</div>
                </div>
            </div>

            {bar && (
                // data-scroll-inset: 좁은 화면의 고정 막대 밑에 초점이 가려지지 않도록 그 높이만큼 스크롤 여백 추가(index.css).
                // 저장 실패는 긴 본문 끝이 아니라 '다음' 단추 바로 위에 표시
                <div
                    data-scroll-inset="onboarding-bar"
                    data-error={error ? '' : undefined}
                    className="fixed inset-x-0 bottom-[var(--mb-player-h)] z-[46] border-t border-mb-border bg-mb-surface pb-[var(--mb-onboarding-pb)] lg:static lg:z-auto lg:col-start-2 lg:row-start-3"
                >
                    {error && (
                        <div className={`${COLUMN} pt-3`}>
                            <ErrorNotice>{error}</ErrorNotice>
                        </div>
                    )}
                    <div className={`${COLUMN} flex h-16 items-center justify-between gap-2 sm:h-[72px] lg:gap-5`}>
                        {!singleStep && (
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
                        <Button variant={nextVariant} onClick={onNext} loading={busy} className={`${NEXT_BUTTON} ml-auto`}>
                            {nextLabel}
                        </Button>
                    </div>
                </div>
            )}
        </div>
    )
}
