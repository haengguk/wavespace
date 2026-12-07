const TITLE = 'text-xl font-bold leading-7 text-mb-text'

// 탐색 화면(음악 순위·리뷰·리스트·커뮤니티) 공용 2단 틀. 네 화면의 열 폭·제목·간격을 한곳에서 맞춤.
// 첫 줄은 왼쪽 h1과 같은 크기의 '필터' 제목, 둘째 줄에서 본문과 사이드 첫 카드가 같은 선으로 시작.
// 읽는 순서는 제목 → 사이드(좁은 화면에서는 목록 위 한 줄 필터) → 본문
export default function BrowseLayout({ title, titleAction, side, sideLabel, stickySide = false, mainRef, mainLabel, children }) {
    return (
        <div className="mx-auto max-w-[1200px] px-4 pb-16 pt-8 md:px-6">
            <div className="grid grid-cols-1 gap-y-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-6">
                <div className="flex min-w-0 items-center justify-between gap-4 lg:col-start-1 lg:row-start-1">
                    <h1 className={TITLE}>{title}</h1>
                    {titleAction}
                </div>
                <h2 className={`${TITLE} hidden lg:col-start-2 lg:row-start-1 lg:block`}>필터</h2>
                <aside
                    aria-label={sideLabel}
                    className={`min-w-0 lg:col-start-2 lg:row-start-2 lg:self-start ${stickySide ? 'lg:sticky lg:top-20' : ''}`}
                >
                    {side}
                </aside>
                <section ref={mainRef} aria-label={mainLabel ?? title} className="min-w-0 scroll-mt-24 lg:col-start-1 lg:row-start-2">
                    {children}
                </section>
            </div>
        </div>
    )
}
