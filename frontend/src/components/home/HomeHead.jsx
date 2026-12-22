import useRememberedCover, { NO_COVER } from '../../hooks/useRememberedCover'
import { FALLBACK_DARK } from '../../utils/coverTone'
import CoverHead from '../layout/CoverHead'
import HomeComposer from './HomeComposer'
import HomeDig from './HomeDig'

// 머리 색 출처: 옆에 보이는 다음 디깅 곡(이번 주를 다 들었으면 내 취향 디깅) → 추천 곡(또는 인기 곡) 첫 곡 → 딥 차콜.
// 정해지기 전에는 지난번 커버
function useHeadCover(userId, dig, nextDig, popular) {
    const weekly = dig.state === 'ready' && dig.data?.status === 'READY' ? dig.data.songs?.[0]?.imageUrl : null
    const next = weekly || nextDig.songs[0]?.imageUrl
    const settled = Boolean(next) || (dig.state !== 'loading' && !nextDig.loading && popular.state !== 'loading')
    return useRememberedCover(`mb-home-cover:${userId}`, settled, next || popular.songs[0]?.imageUrl)
}

export default function HomeHead({ user, dig, nextDig, popular, compact }) {
    const cover = useHeadCover(user?.id, dig, nextDig, popular)
    const none = cover === NO_COVER
    return (
        <CoverHead cover={none ? null : cover} tone={none ? FALLBACK_DARK : undefined}>
            <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-5 px-5 pb-7 pt-6 md:px-10 md:pb-10 md:pt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-12 lg:pb-16 lg:pt-14 xl:grid-cols-[minmax(0,1fr)_460px] xl:gap-16">
                <HomeComposer username={user?.username} />
                <HomeDig summary={dig} next={nextDig} compact={compact} />
            </div>
        </CoverHead>
    )
}
