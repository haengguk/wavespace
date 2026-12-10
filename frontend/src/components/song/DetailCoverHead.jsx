import CoverHead from '../layout/CoverHead'

// 곡·앨범·리뷰 상세의 색 머리. 뒤로 줄 → 커버 | 아래 정렬 제목 블록과 동작. 탭은 머리 밖 본문 맨 위.
// 모바일은 가운데 정렬로 커버를 위에 둠. compact는 커버가 주인공이 아닌 화면(리뷰 상세): 작은 커버를 모바일에서도 옆에 두고 왼쪽 정렬
export default function DetailCoverHead({ cover, label, top, art, actions, compact = false, children }) {
    const grid = !compact
        ? 'grid-cols-1 justify-items-center gap-7 text-center md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:items-end md:justify-items-start md:gap-10 md:text-left lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-12'
        : art
            ? 'grid-cols-[96px_minmax(0,1fr)] items-center gap-5 text-left md:grid-cols-[160px_minmax(0,1fr)] md:items-end md:gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10'
            : 'grid-cols-1 text-left'
    return (
        <CoverHead cover={cover} aria-label={label}>
            <div className={`mx-auto max-w-[1200px] px-5 md:px-10 ${compact ? 'pb-10 md:pb-12' : 'pb-12 md:pb-16'}`}>
                <div className="flex min-h-14 items-center justify-between gap-2 pt-1">{top}</div>
                <div className={`mt-2 grid md:mt-3 ${grid}`}>
                    {art && <div className={compact ? 'w-full' : 'w-[min(70vw,300px)] md:w-full'}>{art}</div>}
                    <div className="w-full min-w-0">
                        {children}
                        {actions && <div className={compact ? 'mt-5' : 'mt-7'}>{actions}</div>}
                    </div>
                </div>
            </div>
        </CoverHead>
    )
}
