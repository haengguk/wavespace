// 인증 화면 공통 틀. 카드·로고 없이 흰 바탕 가운데 400px 한 열(로고는 인증 전용 머리에 있음).
// 768px 이상은 머리 아래 화면 높이 안에서 세로 가운데보다 조금 위(아래 여백이 더 큼), 긴 폼은 위에서부터 그대로
export default function AuthCard({ title, icon: Icon, children, footer }) {
    return (
        <div className="mx-auto flex max-w-[432px] flex-col px-4 pb-16 pt-8 sm:pt-14 md:min-h-[calc(100svh-4rem)] md:justify-center md:pb-[14vh] md:pt-12">
            <div>
                {Icon && (
                    <span aria-hidden="true" className="mb-5 flex h-10 w-10 items-center justify-center rounded-full bg-mb-surface-2 text-mb-text">
                        <Icon className="h-5 w-5" />
                    </span>
                )}
                <h1 className="text-headline font-bold leading-tight text-mb-text">{title}</h1>
                {children}
                {footer && <p className="mt-6 text-center text-sm text-mb-text-2">{footer}</p>}
            </div>
        </div>
    )
}
