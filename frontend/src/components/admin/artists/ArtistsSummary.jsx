import { ADMIN_ARTIST_COVERAGE_URL } from '../../../api/admin'
import { useRetainedData } from '../../../hooks/useRetainedData'
import { formatCount } from '../../../utils/adminStats'
import { Skeleton } from '../../ui'
import SummaryPanel from '../SummaryPanel'
import ChartCard, { ChartTable } from '../charts/ChartCard'
import Donut from '../charts/Donut'
import { MeterList } from '../charts/Meter'
import { shareText } from '../charts/chartFormat'
import { MUTED_TONE, categoryTone } from '../charts/vizColors'
import { Kept, SectionError } from '../AdminSection'

const OPEN_KEY = 'wavespace_admin_artists_summary'

const META_LABEL = {
    PHOTO: '프로필 사진',
    BANNER: '배경 사진',
    MBID: 'MBID',
    FANART: 'Fanart',
    SIMILAR: '유사 아티스트',
    INFO: '위키데이터 정보',
}

// 있음 비율 막대. 메타별 확인 전 수는 표에, 합친 대기 수는 맨 아래 한 줄에. Fanart 키가 없으면 수집하지 않으니 그 사실을 적음.
// 아티스트가 0명이면 0/0 막대 여섯 줄 대신 빈 문구 한 줄
function CoverageCard({ data, className = '' }) {
    if (data.artists === 0) {
        return (
            <ChartCard title="메타 보유율" table={false} className={className}>
                <p className="py-6 text-center text-sm text-mb-text-2">등록된 아티스트가 없습니다</p>
            </ChartCard>
        )
    }
    const items = data.coverage.map((item) => {
        const label = META_LABEL[item.meta] ?? item.meta
        const idle = item.meta === 'FANART' && !data.fanartEnabled
        return {
            key: item.meta,
            label,
            value: item.found,
            max: data.artists,
            valueText: shareText(item.found, data.artists),
            statusText: idle ? '키가 없어 수집하지 않음' : null,
        }
    })
    return (
        <ChartCard
            title="메타 보유율"
            meta={`아티스트 ${formatCount(data.artists)}명`}
            note={data.waiting > 0 ? `하나라도 확인 전인 아티스트 ${formatCount(data.waiting)}명. 수집 작업이 차례로 채웁니다` : '모든 메타를 한 번씩 확인했습니다'}
            className={className}
        >
            <MeterList items={items} />
            <ChartTable
                caption={`메타 보유율, 아티스트 ${formatCount(data.artists)}명`}
                columns={['메타', '있음', '없음', '확인 전']}
                rows={data.coverage.map((item) => ({
                    key: item.meta,
                    cells: [META_LABEL[item.meta] ?? item.meta, formatCount(item.found), formatCount(item.none), formatCount(item.pending)],
                }))}
            />
        </ChartCard>
    )
}

// 화면에 지금 보이는 프로필 사진의 출처. 관리자 지정 > Fanart > 위키미디어 순으로 고름
function ShownPhotoCard({ data, className = '' }) {
    const { shownPhoto } = data
    const parts = [
        { key: 'manual', label: '관리자 지정', value: shownPhoto.manual, tone: categoryTone(0) },
        ...(data.fanartEnabled ? [{ key: 'fanart', label: 'Fanart', value: shownPhoto.fanart, tone: categoryTone(1) }] : []),
        { key: 'wikimedia', label: '위키미디어', value: shownPhoto.wikimedia, tone: categoryTone(2) },
        { key: 'none', label: '사진 없음', value: shownPhoto.none, tone: MUTED_TONE },
    ]
    return (
        <ChartCard
            title="보이는 사진 출처"
            meta={data.artists > 0 ? `${formatCount(data.artists)}명` : null}
            note={`관리자 지정이 가장 앞서고, 그다음은 ${data.fanartEnabled ? 'Fanart, 위키미디어 순입니다' : '위키미디어입니다'}`}
            table={data.artists > 0}
            className={className}
        >
            <Donut title="보이는 프로필 사진 출처" parts={parts} noun="명" centerLabel="아티스트" emptyText="등록된 아티스트가 없습니다" />
        </ChartCard>
    )
}

function SummaryBody() {
    const result = useRetainedData(ADMIN_ARTIST_COVERAGE_URL, 'Failed to fetch artist coverage')
    if (result.error) return <SectionError message="메타 보유율을 불러오지 못했습니다." onRetry={result.retry} />
    if (!result.data) {
        return (
            <div aria-busy="true" className="grid gap-3 md:grid-cols-5">
                <Skeleton height={300} borderRadius={14} containerClassName="md:col-span-3" />
                <Skeleton height={300} borderRadius={14} containerClassName="md:col-span-2" />
            </div>
        )
    }
    return (
        <Kept busy={result.busy} className="grid gap-3 md:grid-cols-5">
            <CoverageCard data={result.data} className="md:col-span-3" />
            <ShownPhotoCard data={result.data} className="md:col-span-2" />
        </Kept>
    )
}

// 아티스트 목록 위 접히는 요약. 지금 시점의 보유율이라 기간 고르기는 없음
export default function ArtistsSummary({ className = '' }) {
    return (
        <SummaryPanel storageKey={OPEN_KEY} className={className}>
            <SummaryBody />
        </SummaryPanel>
    )
}
