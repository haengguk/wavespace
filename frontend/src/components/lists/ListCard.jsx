import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { CoverArt } from '../ui'

const COVER_SLOTS = 4

// "담긴 리스트"에 쓰는 카드. 커버 네 장을 겹치지 않고 한 줄로 놓고, 없는 칸은 바탕색으로 비워 둠.
// owner를 넘기면 작성자를 메타 줄 맨 앞에 보이며, 피드처럼 작성자를 이미 밝힌 곳에서는 생략
export default function ListCard({ list, owner }) {
    const covers = Array.from({ length: COVER_SLOTS }, (_, index) => list.previewImages?.[index] ?? null)
    const empty = list.itemCount === 0
    const meta = empty
        ? ['항목 없음', '나만 볼 수 있음']
        : [owner?.username, list.ranked ? '순위' : null, `${list.itemCount}개`, `좋아요 ${list.likeCount}`]

    return (
        <Link to={`/lists/${list.id}`} className="block min-w-0 mb-tile p-3 hover:bg-mb-surface-2">
            <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                {covers.map((cover, index) => (
                    cover
                        ? <CoverArt key={index} src={cover.replace('100x100', '200x200')} alt="" className="w-full" />
                        : <div key={index} className="aspect-square rounded bg-mb-surface-2" />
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
