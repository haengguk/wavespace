import CoverHead from '../layout/CoverHead'

// 곡·앨범 상세의 색 머리. 뒤로 줄 → 커버 | 아래 정렬 제목 블록과 동작. 탭은 머리 밖 본문 맨 위.
// 모바일은 가운데 정렬로 커버를 위에 둠
export default function DetailCoverHead({ cover, label, top, art, actions, children }) {
    return (
        <CoverHead cover={cover} aria-label={label}>
            <div className="mx-auto max-w-[1200px] px-5 pb-12 md:px-10 md:pb-16">
                <div className="flex min-h-14 items-center justify-between gap-2 pt-1">{top}</div>
                <div className="mt-2 grid grid-cols-1 justify-items-center gap-7 text-center md:mt-3 md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:items-end md:justify-items-start md:gap-10 md:text-left lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-12">
                    <div className="w-[min(70vw,300px)] md:w-full">{art}</div>
                    <div className="w-full min-w-0">
                        {children}
                        {actions && <div className="mt-7">{actions}</div>}
                    </div>
                </div>
            </div>
        </CoverHead>
    )
}
