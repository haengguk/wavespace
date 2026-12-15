// 점은 단계 표시 전용. 이동은 하단 단추로만.
// 양옆 단추가 차지하고 남은 폭에 맞춤. 먼저 잇는 선이 짧아지고, 100px보다 좁으면(cqw) 점과 간격도 함께 작아짐
export default function OnboardingProgress({ step, total }) {
    return (
        <ol aria-label="온보딩 진행" className="flex min-w-0 max-w-[132px] flex-1 items-center [container-type:inline-size] sm:max-w-[372px]">
            {Array.from({ length: total }, (_, index) => {
                const number = index + 1
                const reached = number <= step
                return (
                    <li key={number} aria-current={number === step ? 'step' : undefined} className="flex min-w-0 flex-1 items-center last:flex-none">
                        <span
                            aria-hidden="true"
                            className={`h-[min(12px,12cqw)] w-[min(12px,12cqw)] shrink-0 rounded-full transition-colors duration-[var(--mb-dur-2)] ${reached ? 'bg-mb-accent' : 'bg-mb-border'}`}
                        />
                        {number === step && <span className="sr-only">{total}단계 중 {number}단계</span>}
                        {number < total && (
                            <span aria-hidden="true" className="relative mx-[min(2px,1cqw)] h-0.5 flex-1 bg-mb-border sm:mx-1.5">
                                <span data-filled={number < step} className="mb-progress-fill absolute inset-0 bg-mb-accent" />
                            </span>
                        )}
                    </li>
                )
            })}
        </ol>
    )
}
