// 앨범·곡 상세 공통 히어로. 커버 색을 배경에 번지게 해 대상마다 다른 첫인상
export default function DetailHero({ backdrop, cover, info, panel }) {
    return (
        <header className="mb-tint relative isolate overflow-hidden rounded-xl border border-mb-border/80 bg-mb-surface">
            {backdrop && (
                <div aria-hidden="true" className="absolute inset-0 -z-10">
                    {/* 검은 커버에서도 mb-tint 보조 글자가 4.5:1을 넘는 번짐 세기 상한 */}
                    <div className="absolute -inset-16 bg-cover bg-center opacity-30 blur-3xl saturate-150" style={{ backgroundImage: `url("${backdrop}")` }} />
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-white/40 to-mb-surface" />
                </div>
            )}
            <div className="grid grid-cols-1 gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-center">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
                    {cover}
                    <div className="min-w-0">{info}</div>
                </div>
                {panel}
            </div>
        </header>
    )
}
