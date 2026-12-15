import { useState } from 'react'
import SegmentedControl from '../ui/SegmentedControl'
import ListMorph from './ListMorph'
import LiveCard from './LiveCard'
import PostCard from './PostCard'
import RatingCard from './RatingCard'
import VisualSkeleton from './VisualSkeleton'

const VIEWS = [
    { key: 'fan', label: '부채꼴' },
    { key: 'list', label: '순위 목록' },
]

function ListVisual({ tracks }) {
    const [view, setView] = useState('fan')
    return (
        <div className="flex flex-col items-center gap-8">
            <SegmentedControl label="리스트 보기" items={VIEWS} value={view} onChange={setView} className="w-full max-w-[16rem]" />
            <ListMorph tracks={tracks} view={view} />
        </div>
    )
}

// 기능 탭 그림. 패널마다 실제로 동작하는 부품 하나(별점 분포·리스트 전환·글 카드·공연과 세트리스트).
// 순위를 기다리는 동안 같은 높이 자리, 받을 수 없으면 조용한 안내 한 줄
export default function FeatureVisual({ panel, picks, tracks, concert, status = 'ready' }) {
    if (tracks.length === 0) {
        if (status === 'loading') return <VisualSkeleton />
        return (
            <div className="mb-tile flex min-h-[200px] items-center justify-center rounded-[28px] p-8 text-center">
                <p className="break-keep text-body text-mb-text-2">지금은 예시 곡을 불러올 수 없습니다. {panel.more.label}에서 실제 화면을 볼 수 있습니다.</p>
            </div>
        )
    }
    if (panel.key === 'record') return picks.record ? <RatingCard key={picks.record.id} track={picks.record} /> : null
    if (panel.key === 'list') return <ListVisual tracks={picks.list} />
    if (panel.key === 'community') {
        return picks.community ? (
            <div>
                <PostCard track={picks.community} />
                <p className="mt-3 text-sm text-mb-text-2">글쓴이와 문구는 예시입니다. 곡과 미리듣기는 실제입니다.</p>
            </div>
        ) : null
    }
    return <LiveCard tracks={tracks} concert={concert} lead={picks.live} />
}
