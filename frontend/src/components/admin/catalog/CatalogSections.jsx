import BarSeries from '../charts/BarSeries'
import ChartCard from '../charts/ChartCard'
import Funnel from '../charts/Funnel'
import { MeterList } from '../charts/Meter'
import SegmentBar from '../charts/SegmentBar'
import { describeChange } from '../charts/chartFormat'
import { MUTED_TONE, ordinalTone } from '../charts/vizColors'
import { formatCount } from '../../../utils/adminStats'
import { formatRelativeTime } from '../../../utils/formatRelativeTime'

// 차트 수집은 매일 04:00. 하루 + 여유 2시간을 넘기면 한 번 놓친 것, 이틀을 넘기면 멈춘 것
const FRESH_HOURS = 26
const STALE_HOURS = 50
const COUNTRY_LABELS = { KR: '한국', US: '미국', JP: '일본', GB: '영국' }
const CHART_TYPE_LABELS = { SONGS: '곡 차트', ALBUMS: '앨범 차트' }

// 정상 > 제공 중단 > 삭제 순서라 순서 색(진함 → 옅음), 삭제는 회색
function statusParts(statuses) {
    return [
        { key: 'active', label: '정상', value: statuses.active, tone: ordinalTone(0) },
        { key: 'unavailable', label: '제공 중단', value: statuses.unavailable, tone: ordinalTone(2) },
        { key: 'removed', label: '삭제', value: statuses.removed, tone: MUTED_TONE },
    ]
}

const totalOf = (statuses) => statuses.active + statuses.unavailable + statuses.removed

// 곡·앨범의 지금 상태. 정상이 대부분이라 두꺼운 막대 안 비율보다 범례의 수가 읽힘(얇은 막대)
export function CatalogStatusCard({ data, className = '' }) {
    const rows = [
        { key: 'songs', title: '곡', statuses: data.songs },
        { key: 'albums', title: '앨범', statuses: data.albums },
    ]
    return (
        <ChartCard title="카탈로그 상태" meta="지금" note="제공 중단은 스토어에서 내려간 곡·앨범입니다" table={rows.some((row) => totalOf(row.statuses) > 0)} className={className}>
            <div className="space-y-5">
                {rows.map((row) => (
                    <div key={row.key}>
                        <p className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="text-mb-text">{row.title}</span>
                            <span className="tabular-nums text-mb-text-2">{formatCount(totalOf(row.statuses))}개</span>
                        </p>
                        <SegmentBar
                            title={`${row.title} 상태`}
                            parts={statusParts(row.statuses)}
                            noun="개"
                            emptyText={`등록된 ${row.title}이 없습니다`}
                            className="mt-2"
                        />
                    </div>
                ))}
            </div>
        </ChartCard>
    )
}

// action: 이 카드에만 걸리는 기간 고르기(상태·수집·공연 카드는 지금 시점)
export function AlbumAdditionsCard({ data, action, className = '' }) {
    const { albumsAdded, albumAdditions, unit, range } = data
    const change = describeChange({ value: albumsAdded.value, previous: albumsAdded.previous, unit: '개' })
    const compare = change && (change.direction === 0
        ? `이전 ${range.days}일과 같습니다`
        : `이전 ${range.days}일보다 ${change.amount} ${change.direction > 0 ? '많습니다' : '적습니다'}`)
    return (
        <ChartCard
            title="새로 들어온 앨범"
            meta={`${formatCount(albumsAdded.value)}개`}
            note={compare ? `${compare}. 곡은 들어온 시각이 없어 앨범만 셉니다` : '곡은 들어온 시각이 없어 앨범만 셉니다'}
            table={albumsAdded.value > 0}
            action={action}
            className={className}
        >
            <BarSeries
                title="새로 들어온 앨범"
                points={albumAdditions}
                unit={unit}
                noun="개"
                periodLabel={`최근 ${range.days}일`}
                emptyText="이 기간에 들어온 앨범이 없습니다"
                height={140}
                heading={false}
            />
        </ChartCard>
    )
}

function freshness(fetchedAt, now) {
    const hours = (now - new Date(fetchedAt).getTime()) / 3_600_000
    if (hours > STALE_HOURS) return { hours, status: 'danger', statusText: '이틀 넘게 멈춤' }
    if (hours > FRESH_HOURS) return { hours, status: 'warn', statusText: '하루 넘게 안 받음' }
    return { hours, status: 'ok', statusText: null }
}

// 막대는 마지막 수집 뒤 흐른 시간. 기준선이 하루 수집 허용 간격
export function ChartFreshnessCard({ fetches, now, className = '' }) {
    const items = fetches.map((fetch) => {
        const state = freshness(fetch.fetchedAt, now)
        return {
            key: `${fetch.country}-${fetch.chartType}`,
            label: `${COUNTRY_LABELS[fetch.country] ?? fetch.country} ${CHART_TYPE_LABELS[fetch.chartType] ?? fetch.chartType}`,
            value: Math.min(state.hours, STALE_HOURS),
            max: STALE_HOURS,
            valueText: formatRelativeTime(fetch.fetchedAt, now),
            status: state.status,
            statusText: state.statusText,
        }
    })
    return (
        <ChartCard title="차트 수집" meta="마지막으로 받은 때" note="매일 04:00 수집" table={false} className={className}>
            {items.length === 0
                ? <p className="py-6 text-center text-sm text-mb-text-2">아직 받은 차트가 없습니다</p>
                : <MeterList items={items} target={{ value: FRESH_HOURS, max: STALE_HOURS, label: '허용 간격', text: `${FRESH_HOURS}시간` }} end={`${STALE_HOURS}시간`} />}
        </ChartCard>
    )
}

// 출연진 문구가 상세에 있어 상세를 받아야 아티스트를 붙일 수 있음. 확신 못 한 후보는 화면에 안 보여 따로 적음
export function ConcertFunnelCard({ concerts, className = '' }) {
    const steps = [
        { key: 'active', label: '활성 공연', value: concerts.active },
        { key: 'detailed', label: '상세 받음', value: concerts.detailed },
        { key: 'linked', label: '아티스트 확정', value: concerts.linked },
    ]
    return (
        <ChartCard
            title="공연 연결"
            meta="지금"
            note={concerts.suggestedOnly > 0 ? `확신 못 한 후보만 있는 공연 ${formatCount(concerts.suggestedOnly)}개는 화면에 보이지 않습니다` : null}
            table={concerts.active > 0}
            className={className}
        >
            <Funnel title="공연 연결" steps={steps} noun="개" countLabel="공연" emptyText="활성 공연이 없습니다" />
        </ChartCard>
    )
}
