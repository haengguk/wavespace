// 커버가 없는 화면의 흰 머리. 큰 제목·설명·오른쪽 동작, 아래에 필터·탭 자리
// top: 제목 위 뒤로 줄. 있으면 위 여백을 줄여 제목 자리가 크게 내려가지 않게 함
export default function PageHead({ title, description, actions, top, titleProps, className = '', children }) {
    return (
        <header className={`pb-4 md:pb-8 ${top ? 'pt-3 md:pt-6' : 'pt-6 md:pt-12'} ${className}`}>
            {top && <div className="mb-2 md:mb-4">{top}</div>}
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="text-headline font-bold tracking-[-0.03em] text-mb-text [overflow-wrap:anywhere] md:text-display" {...titleProps}>{title}</h1>
                    {description && <p className="mt-2 max-w-[60ch] text-body text-mb-text-2">{description}</p>}
                </div>
                {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {children && <div className="mt-4 md:mt-6">{children}</div>}
        </header>
    )
}
