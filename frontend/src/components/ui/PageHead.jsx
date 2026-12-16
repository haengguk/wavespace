// 커버가 없는 화면의 흰 머리. 제목·설명·오른쪽 동작, 아래에 필터·탭 자리.
// 첫 화면에 목록이 바로 보이도록 제목과 여백을 작게 유지
// top: 제목 위 뒤로 줄. 있으면 위 여백을 줄여 제목 자리가 크게 내려가지 않게 함
export default function PageHead({ title, description, actions, top, titleProps, className = '', children }) {
    return (
        <header className={`pb-4 ${top ? 'pt-3 md:pt-4' : 'pt-5 md:pt-6'} ${className}`}>
            {top && <div className="mb-1">{top}</div>}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-headline-sm font-bold leading-[1.3] tracking-[-0.02em] text-mb-text [overflow-wrap:anywhere]" {...titleProps}>{title}</h1>
                    {description && <p className="mt-1 max-w-[60ch] text-sm text-mb-text-2">{description}</p>}
                </div>
                {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {children && <div className="mt-3">{children}</div>}
        </header>
    )
}
