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

export default function OnboardingLayout({ step, singleStep = false, onPrev, onNext, nextLabel, busy, error, laterLabel = '나중에 하기', onLater, children }) {
    return (
        <div className="pb-[calc(88px+env(safe-area-inset-bottom))] sm:pb-[calc(104px+env(safe-area-inset-bottom))]">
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
                <ErrorNotice className="mt-4">{error}</ErrorNotice>
            </div>

            <div className="fixed inset-x-0 bottom-[var(--mb-player-h)] z-[46] border-t border-mb-border bg-mb-surface pb-[var(--mb-onboarding-pb)]">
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
