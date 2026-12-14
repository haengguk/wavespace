import { useState } from 'react'
import SegmentedControl from '../ui/SegmentedControl'
import { ConcertLink, SetlistCard } from './LiveCards'
import ListMorph from './ListMorph'
import PostCard from './PostCard'
import RatingCard from './RatingCard'

const VIEWS = [
    { key: 'fan', label: '부채꼴' },
    { key: 'list', label: '순위 목록' },
]

// 패널 색과 같은 곡을 먼저, 순위에 없으면 미리듣기가 있는 앞쪽 곡
const pick = (tracks, title) => tracks.find((track) => track.title === title)
    ?? tracks.find((track) => track.previewUrl)
    ?? tracks[0]
    ?? null

function ListVisual({ tracks }) {
    const [view, setView] = useState('fan')
    return (
        <div className="flex flex-col items-center gap-8">
            <SegmentedControl label="리스트 보기" items={VIEWS} value={view} onChange={setView} className="w-full max-w-[16rem]" />
            <ListMorph tracks={tracks} view={view} />
        </div>
    )
}

function LiveVisual({ tracks, concert }) {
    return (
        <div className="flex flex-col gap-3">
            {concert && <ConcertLink concert={concert} />}
            <SetlistCard tracks={tracks} lead={pick(tracks, 'Superpowers')} />
        </div>
    )
}

// 기능 탭 오른쪽. 패널마다 실제로 동작하는 부품 하나
export default function FeatureVisual({ panel, tracks, concert }) {
    const record = pick(tracks, 'Shivers')
    const post = pick(tracks, 'Tom and Jerry')
    return (
        <div className="px-5 pb-8 sm:px-8 md:py-14 md:pl-0 md:pr-12 lg:pr-14">
            {panel.key === 'record' && record && <RatingCard key={record.id} track={record} />}
            {panel.key === 'list' && <ListVisual tracks={tracks} />}
            {panel.key === 'community' && post && <PostCard track={post} />}
            {panel.key === 'live' && <LiveVisual tracks={tracks} concert={concert} />}
        </div>
    )
}
