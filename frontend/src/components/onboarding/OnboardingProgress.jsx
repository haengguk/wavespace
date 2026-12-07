// 점은 단계 표시일 뿐이고 이동은 하단 버튼으로만 한다.
export default function OnboardingProgress({ step, total }) {
    return (
        <ol aria-label="온보딩 진행" className="flex items-center">
            {Array.from({ length: total }, (_, index) => {
                const number = index + 1
                const reached = number <= step
                return (
                    <li key={number} aria-current={number === step ? 'step' : undefined} className="flex items-center">
                        <span
                            aria-hidden="true"
                            className={`h-3 w-3 rounded-full transition-colors duration-[var(--mb-dur-2)] ${reached ? 'bg-mb-accent' : 'bg-mb-border'}`}
                        />
                        {number === step && <span className="sr-only">{total}단계 중 {number}단계</span>}
                        {number < total && (
                            <span aria-hidden="true" className="relative mx-0.5 h-0.5 w-2 bg-mb-border sm:mx-1.5 sm:w-12">
                                <span data-filled={number < step} className="mb-progress-fill absolute inset-0 bg-mb-accent" />
                            </span>
                        )}
                    </li>
                )
            })}
        </ol>
    )
}
