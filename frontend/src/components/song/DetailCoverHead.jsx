import CoverHead from '../layout/CoverHead'

// 곡·앨범·리뷰 상세의 색 머리. 뒤로 줄 → 커버 | 아래 정렬 제목 블록과 동작. 탭은 머리 밖 본문 맨 위.
// 모바일은 가운데 정렬로 커버를 위에 둠. compact는 작은 커버를 모바일에서도 옆에 두고 왼쪽 정렬(리뷰·리스트 상세).
// 세로가 낮은 화면에서는 커버를 줄이고 폭이 되면 글 옆에 둠.
// 모바일 커버는 두 줄 제목까지 둥근 단추가 하단 탭에 가리지 않는 크기. dvh는 주소창이 접힐 때 커버가 커져 쓰지 않음.
// backdrop은 커버 색 대신 머리에 까는 배경 사진(BannerPhoto)이고 tone은 그때 쓰는 글자색 체계.
// extra는 compact에서 제목 블록 아래에 붙는 설명·동작. 모바일은 커버 아래 전체 폭, md부터 제목 블록과 같은 열
export default function DetailCoverHead({ cover, tone, backdrop, label, top, art, actions, extra, compact = false, children }) {
    const grid = !compact
        ? 'grid-cols-1 justify-items-center gap-5 text-center md:grid-cols-[minmax(0,260px)_minmax(0,1fr)] md:items-end md:justify-items-start md:gap-10 md:text-left lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-12 [@media(max-height:500px)]:gap-5 [@media(max-height:500px)]:min-[480px]:grid-cols-[160px_minmax(0,1fr)] [@media(max-height:500px)]:min-[480px]:items-center [@media(max-height:500px)]:min-[480px]:justify-items-start [@media(max-height:500px)]:min-[480px]:gap-6 [@media(max-height:500px)]:min-[480px]:text-left'
        : art
            // 설명이 붙으면 글 묶음이 커버보다 길어지므로 위 정렬, 아니면 곡 머리처럼 아래 정렬
            ? `grid-cols-[96px_minmax(0,1fr)] items-center gap-x-5 gap-y-4 text-left md:grid-cols-[160px_minmax(0,1fr)] md:gap-x-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-x-10 ${extra ? 'md:items-start' : 'md:items-end'}`
            : 'grid-cols-1 text-left'
    return (
        <CoverHead cover={cover} tone={tone} underBar={Boolean(backdrop)} aria-label={label}>
            {backdrop}
            <div className={`relative mx-auto max-w-[1200px] px-5 md:px-10 ${compact ? 'pb-10 md:pb-12' : 'pb-10 md:pb-16 [@media(max-height:500px)]:pb-8'}`}>
                <div className="flex min-h-14 items-center justify-between gap-2 pt-1">{top}</div>
                <div className={`mt-2 grid md:mt-3 ${compact ? '' : '[@media(max-height:500px)]:mt-0'} ${grid}`}>
                    {art && <div className={compact ? 'w-full' : 'w-[clamp(160px,24svh,220px)] md:w-full [@media(max-height:500px)]:w-[120px] [@media(max-height:500px)]:min-[480px]:w-full'}>{art}</div>}
                    {/* extra가 있으면 모바일에서 이 묶음을 풀어(contents) 설명이 다음 줄 전체 폭으로 내려가게 함 */}
                    <div className={extra && art ? 'contents md:block md:min-w-0' : 'w-full min-w-0'}>
                        <div className="min-w-0">
                            {children}
                            {actions && <div className={compact ? 'mt-5' : 'mt-6 md:mt-7 [@media(max-height:500px)]:mt-3'}>{actions}</div>}
                        </div>
                        {extra && <div className="col-span-2 min-w-0 md:mt-4">{extra}</div>}
                    </div>
                </div>
            </div>
        </CoverHead>
    )
}
