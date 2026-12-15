import { PROFILE_CONTAINER } from './profileLayout'

// 프로필 머리 아래 본문. lg부터 오른쪽 320px 칸에 취향 일치·평점(aside)을 두고, 좁은 화면은 최애·최근 활동 → aside → 탭 한 열.
// 옆 칸이 왼쪽 두 줄에 걸치므로 남는 높이는 둘째 줄(1fr)이 받아 최근 활동과 탭 사이가 벌어지지 않음. 옆 칸이 비면 왼쪽이 전체 폭,
// 긴 목록을 내려도 옆 칸은 따라 내려옴
export default function ProfileBody({ banner, intro, aside, children }) {
    return (
        <div className={`${PROFILE_CONTAINER} pb-8 pt-8 md:pb-16 md:pt-10`}>
            {banner}
            <div className="grid grid-cols-1 gap-x-12 gap-y-10 md:gap-y-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:has-[>aside:empty]:grid-cols-1">
                <div className="min-w-0 space-y-10 md:space-y-12 lg:col-start-1 lg:row-start-1">{intro}</div>
                <aside aria-label="취향과 평점" className="min-w-0 space-y-10 empty:hidden md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:gap-x-12 md:max-lg:space-y-0 md:max-lg:[&>:only-child]:col-span-2 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
                    {aside}
                </aside>
                <div className="min-w-0 lg:col-start-1 lg:row-start-2">{children}</div>
            </div>
        </div>
    )
}
