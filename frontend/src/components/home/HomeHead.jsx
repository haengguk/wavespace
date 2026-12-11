import { useEffect, useState } from 'react'
import { FALLBACK_DARK } from '../../utils/coverTone'
import CoverHead from '../layout/CoverHead'
import HomeComposer from './HomeComposer'
import HomeDig from './HomeDig'

const COVER_KEY = 'mb-home-cover:'
const NO_COVER = 'none'

// 홈을 다시 열 때마다 연회색에서 시작해 번쩍이지 않도록 지난번 머리 커버를 사용자별로 기억
const readLastCover = (userId) => {
    try {
        return sessionStorage.getItem(COVER_KEY + userId)
    } catch {
        return null
    }
}

// 머리 색 출처: 이번 주 디깅 다음 곡 → 지금 인기 곡 1위 → 딥 차콜. 정해지기 전에는 지난번 커버
function useHeadCover(userId, dig, popular) {
    const [last] = useState(() => readLastCover(userId))
    const next = dig.state === 'ready' && dig.data?.status === 'READY' ? dig.data.songs?.[0]?.imageUrl : null
    const settled = Boolean(next) || (dig.state !== 'loading' && popular.state !== 'loading')
    const cover = settled ? next || popular.songs[0]?.imageUrl || NO_COVER : last

    useEffect(() => {
        if (!settled) return
        try {
            sessionStorage.setItem(COVER_KEY + userId, cover)
        } catch {
            // 저장하지 못하면 다음에도 연회색에서 시작
        }
    }, [settled, cover, userId])

    return cover
}

export default function HomeHead({ user, dig, popular, compact }) {
    const cover = useHeadCover(user?.id, dig, popular)
    const none = cover === NO_COVER
    return (
        <CoverHead cover={none ? null : cover} tone={none ? FALLBACK_DARK : undefined}>
            <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-3 px-5 pb-7 pt-6 md:px-10 md:pb-10 md:pt-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-12 lg:pb-16 lg:pt-14 xl:grid-cols-[minmax(0,1fr)_460px] xl:gap-16">
                <HomeComposer username={user?.username} />
                <HomeDig summary={dig} compact={compact} />
            </div>
        </CoverHead>
    )
}
