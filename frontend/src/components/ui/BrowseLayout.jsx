import PageHead from './PageHead'

// 목록 화면(새 앨범·순위·리뷰·리스트·회원·커뮤니티) 공용 틀. 흰 머리(큰 제목 + 동작 + 조건 줄) 아래 목록.
// 커버 격자와, 넓은 화면에서 열이 여럿인 줄 목록(순위·리스트·회원·평가 기록)은 1200px를 다 씀.
// 글을 읽는 리뷰 피드만 narrow로 가운데 760px 열.
// aside는 조건이 아닌 곁들이 내용(커뮤니티)이라 좁은 화면에서는 숨김
export default function BrowseLayout({ title, description, actions, top, filters, filterLabel, narrow = false, aside, asideLabel, mainRef, mainLabel, children }) {
    const main = (
        <section ref={mainRef} aria-label={mainLabel ?? title} className="min-w-0 scroll-mt-24">
            {children}
        </section>
    )

    return (
        <div className={`mx-auto px-5 pb-8 md:px-10 md:pb-16 ${narrow ? 'max-w-[840px]' : 'max-w-[1200px]'}`}>
            <PageHead title={title} description={description} actions={actions} top={top}>
                {filters && <div role="group" aria-label={filterLabel}>{filters}</div>}
            </PageHead>
            {aside ? (
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-x-10">
                    {main}
                    <aside aria-label={asideLabel} className="hidden self-start lg:sticky lg:top-20 lg:block">{aside}</aside>
                </div>
            ) : main}
        </div>
    )
}
