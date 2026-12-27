import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { CoverArt } from '../ui'
import { coverAt } from '../../utils/coverUrl'

const COVER_SLOTS = 4
// 80px 안팎의 작은 칸이라 리스트 줄의 커버 띠(CoverFan)와 같은 썸네일 모서리·그림자
const THUMB_SHADOW = 'shadow-[0_1px_2px_rgba(0,0,0,0.08)]'

// "담긴 리스트"에 쓰는 카드. 커버 네 장을 겹치지 않고 한 줄로 놓고, 없는 칸은 바탕색으로 비워 둠.
// owner를 넘기면 작성자를 메타 줄 맨 앞에 보이며, 피드처럼 작성자를 이미 밝힌 곳에서는 생략
export default function ListCard({ list, owner }) {
    const covers = Array.from({ length: COVER_SLOTS }, (_, index) => list.previewImages?.[index] ?? null)
    const empty = list.itemCount === 0
    const meta = empty
        ? ['항목 없음', '나만 볼 수 있음']
        : [owner?.username, `항목 ${list.itemCount.toLocaleString()}개`, list.ranked ? '순위 리스트' : null, `좋아요 ${list.likeCount.toLocaleString()}`]

    return (
        <Link to={`/lists/${list.id}`} className="mb-card-hover mb-tile block min-w-0 p-3">
            <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                {covers.map((cover, index) => (
                    cover
                        ? <CoverArt key={index} src={coverAt(cover, 200)} alt="" shadow={THUMB_SHADOW} className="w-full !rounded-md" />
                        : <div key={index} className="aspect-square rounded-md bg-mb-surface-2" />
                ))}
            </div>
            <p className="mt-3 line-clamp-2 font-semibold leading-snug text-mb-text [overflow-wrap:anywhere]">{list.title}</p>
            <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-mb-text-2">
                {list.private && (
                    <span className="inline-flex shrink-0 items-center gap-1">
                        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                        비공개
                    </span>
                )}
                <span className="truncate">{meta.filter(Boolean).join(' · ')}</span>
            </p>
        </Link>
    )
}
