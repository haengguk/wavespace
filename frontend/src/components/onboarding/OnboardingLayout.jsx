import { Button, ErrorNotice } from '../ui'
import OnboardingProgress from './OnboardingProgress'

export const TOTAL_STEPS = 6

// 단계 본문: 왼쪽에 제목·설명, 오른쪽에 콘텐츠. centered면 가운데 정렬 1열이다.
export function StepFrame({ title, description, aside, centered = false, children }) {
    const heading = (
        <>
            <h1 id="onboarding-title" tabIndex={-1} className="text-headline font-bold leading-tight text-mb-text [text-wrap:balance] focus-visible:outline-none">
                {title}
            </h1>
            {description && <p className="mt-3 max-w-[48ch] text-body leading-relaxed text-mb-text-2">{description}</p>}
        </>
    )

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
            <div className="lg:sticky lg:top-24 lg:self-start">
                {heading}
                {aside && <div className="mt-6">{aside}</div>}
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    )
}

// 저장 실패는 긴 본문 끝이 아니라 하단 고정 막대 안, '다음' 단추 바로 위에 표시.
// 막대가 오류 두 줄만큼 높아지므로 본문 아래 여백도 그만큼 늘려 마지막 내용이 막대에 가리지 않도록 방지
export default function OnboardingLayout({ step, singleStep = false, onPrev, onNext, nextLabel, busy, error, laterLabel = '나중에 하기', onLater, children }) {
    return (
        <div
            className={error
                ? 'pb-[calc(144px+env(safe-area-inset-bottom))] sm:pb-[calc(160px+env(safe-area-inset-bottom))]'
                : 'pb-[calc(88px+env(safe-area-inset-bottom))] sm:pb-[calc(104px+env(safe-area-inset-bottom))]'}
        >
            <div className={`mx-auto max-w-[1120px] px-4 md:px-6 ${singleStep ? 'pt-8' : 'pt-4'}`}>
                {!singleStep && (
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={onLater}
                            disabled={busy}
                            className="inline-flex h-11 items-center rounded px-2 text-sm text-mb-text-2 hover:text-mb-text hover:underline disabled:opacity-50"
                        >
                            {laterLabel}
                        </button>
                    </div>
                )}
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
                        <Button variant="secondary" onClick={onLater} disabled={busy} className="min-w-[88px] sm:min-w-[96px]">
                            취소
                        </Button>
                    ) : (
                        <Button
                            variant="secondary"
                            onClick={onPrev}
                            disabled={busy}
                            className={`min-w-[88px] sm:min-w-[96px] ${step === 1 ? 'invisible' : ''}`}
                        >
                            이전
                        </Button>
                    )}
                    {!singleStep && <OnboardingProgress step={step} total={TOTAL_STEPS} />}
                    <Button onClick={onNext} loading={busy} className="min-w-[88px] sm:min-w-[96px]">
                        {nextLabel}
                    </Button>
                </div>
            </div>
        </div>
    )
}
