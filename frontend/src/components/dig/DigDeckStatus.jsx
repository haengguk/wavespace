import { ArrowLeft, ArrowRight } from 'lucide-react'
import useMediaQuery from '../../hooks/useMediaQuery'
import { CoverArt } from '../ui'
import { largeCover } from './largeCover'
import { SWIPE_GUIDE } from './useSwipeHint'

const MAX_COVERS = 3

// 최근 담은 세 곡. 네 번째부터는 가장 오래된 칸에 바꿔 넣어 나머지 커버가 밀리지 않음
function recentCovers(saved) {
    const recent = saved.slice(-MAX_COVERS)
    const first = saved.length - recent.length
    const slots = []
    recent.forEach((card, order) => { slots[(first + order) % MAX_COVERS] = card })
    return slots
}

// 위 줄 왼쪽 한 자리(높이 32px 안). 담은 곡이 있으면 곡 수와 작은 커버, 터치 기기나 휴대폰 폭에서 첫 판단 전이면 미는 방향, 그 밖에는 조건 이름.
// 담김·되돌림은 화면의 낭독 안내가 이미 읽으므로 여기에는 라이브 영역을 두지 않음
export default function DigDeckStatus({ modeLabel, untouched, saved }) {
    const guide = useMediaQuery(SWIPE_GUIDE)

    if (saved.length > 0) {
        return (
            <div className="flex min-w-0 items-center gap-2.5 overflow-x-clip">
                <p className="whitespace-nowrap">담은 곡 <span className="font-semibold text-mb-text">{saved.length}</span></p>
                <div className="flex shrink-0 gap-1" aria-hidden="true">
                    {recentCovers(saved).map((card) => (
                        <span key={card.song.itunesTrackId} className="mb-dig-kept">
                            <CoverArt src={largeCover(card.song.imageUrl)} size={24} priority />
                        </span>
                    ))}
                </div>
            </div>
        )
    }
    if (guide && untouched) {
        return (
            <p className="flex min-w-0 items-center gap-1.5 overflow-x-clip whitespace-nowrap">
                <span className="sr-only">{modeLabel}</span>
                <span className="contents" aria-hidden="true">
                    <ArrowLeft className="h-4 w-4 shrink-0" />
                    <span>밀어서 넘기기 · 담기</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                </span>
            </p>
        )
    }
    return <span className="min-w-0 truncate">{modeLabel}</span>
}
