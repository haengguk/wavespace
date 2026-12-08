import { Button, ErrorNotice, Skeleton } from '../ui'
import { useApiData } from '../../hooks/useApiData'
import SetlistRow from './SetlistRow'

// setlist.fm 데이터는 저장하지 않고 서버 캐시로만 받음. 실패해도 공연 상세의 나머지는 그대로
export default function ConcertSetlists({ kopisId }) {
    const { data, state, retry } = useApiData(`/api/concerts/${kopisId}/setlists`)

    // 서버에 setlist.fm 키가 없으면 구역 자체를 숨김
    if (state === 'ready' && !data?.enabled) return null

    return (
        <section aria-labelledby="concert-setlists-heading">
            <h2 id="concert-setlists-heading" className="mb-3 text-xl font-semibold text-mb-text">이 공연의 세트리스트</h2>

            {state === 'loading' && (
                <div className="rounded-lg border border-mb-border/80 bg-mb-surface p-4" aria-busy="true">
                    <Skeleton height={20} width="40%" />
                    <Skeleton height={16} width="70%" className="mt-2" />
                </div>
            )}

            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>세트리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}

            {state === 'ready' && data.setlists.length === 0 && (
                <p className="rounded-lg border border-mb-border/80 bg-mb-surface px-4 py-5 text-sm text-mb-text-2">
                    이 공연 기간의 세트리스트가 setlist.fm에 아직 없습니다.
                </p>
            )}

            {state === 'ready' && data.setlists.length > 0 && (
                <>
                    <ul className="divide-y divide-mb-border overflow-hidden rounded-lg border border-mb-border/80 bg-mb-surface">
                        {data.setlists.map(({ artist, setlist }) => (
                            <SetlistRow key={setlist.id} setlist={setlist} artistName={artist.name} />
                        ))}
                    </ul>
                    <p className="mt-3 text-sm text-mb-text-2">출처: setlist.fm. 행 끝의 화살표로 원본을 엽니다.</p>
                </>
            )}
        </section>
    )
}
