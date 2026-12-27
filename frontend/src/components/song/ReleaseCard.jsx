import { coverAt } from '../../utils/coverUrl'
import { artistSubjectPath } from '../../utils/reviewSubject'
import { formatReleaseDay, recordTypeLabel, releaseTitle } from '../../utils/release'
import { CoverCard } from '../ui'

// 커버 아래 셋째 줄. 대부분이 정규 앨범이라 형태는 EP·싱글일 때만, KR 차트 밖이면 순위 없이
function releaseMeta(item) {
    return [
        formatReleaseDay(item.releaseDate),
        item.recordType === 'ALBUM' ? null : recordTypeLabel(item.recordType),
        item.chartRank ? `차트 ${item.chartRank}위` : null,
    ].filter(Boolean)
}

// 좁은 칸에서는 항목 사이에서만 줄바꿈. 구분점은 항목 앞 칸에 두고 줄 전체를 그 폭만큼 왼쪽으로 당겨
// 각 줄 머리에 온 구분점은 잘려 보이지 않음(줄 끝에 '·'가 남지 않게)
function ReleaseMeta({ item }) {
    return (
        <p className="mt-1 overflow-hidden text-sm text-mb-text-2">
            <span className="-ml-4 flex flex-wrap">
                {releaseMeta(item).map((part) => (
                    <span key={part} className="whitespace-nowrap before:inline-block before:w-4 before:text-center before:content-['·']">
                        {part}
                    </span>
                ))}
            </span>
        </p>
    )
}

// 신보 한 장. 새로 나온 앨범 화면과 홈 선반이 같이 씀
export default function ReleaseCard({ item }) {
    return (
        <CoverCard
            to={`/albums/${item.itunesCollectionId}`}
            cover={coverAt(item.imageUrl, 300)}
            title={releaseTitle(item.title)}
            artist={item.artist}
            artistTo={artistSubjectPath(item.artist)}
            footer={<ReleaseMeta item={item} />}
        />
    )
}
