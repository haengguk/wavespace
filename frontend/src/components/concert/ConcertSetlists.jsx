import { Button, ErrorNotice, SectionHeader, Skeleton } from '../ui'
import { useApiData } from '../../hooks/useApiData'
import SetlistRow from './SetlistRow'
import { SetlistFmCredit } from './SourceCredit'

// setlist.fm 데이터는 저장하지 않고 서버 캐시로만 받음. 실패해도 공연 상세의 나머지는 그대로
export default function ConcertSetlists({ kopisId }) {
    const { data, state, retry } = useApiData(`/api/concerts/${kopisId}/setlists`)

    // 이틀 공연처럼 같은 아티스트가 여러 줄이어도 출처는 아티스트마다 하나
    const sources = new Map((data?.setlists ?? []).map(({ artist, artistUrl, setlist }) => [artist.name, artistUrl ?? setlist.url]))

    // 서버에 setlist.fm 키가 없으면 구역 자체를 숨김
    if (state === 'ready' && !data?.enabled) return null

    return (
        <section aria-label="이 공연의 세트리스트">
            <SectionHeader title="이 공연의 세트리스트" />

            {state === 'loading' && (
                <div className="border-y border-mb-border py-3" aria-busy="true">
                    <Skeleton height={20} width="40%" />
                    <Skeleton height={16} width="70%" className="mt-1" />
                </div>
            )}

            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>세트리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}

            {state === 'ready' && data.setlists.length === 0 && (
                <p className="text-body text-mb-text-2">이 공연 기간의 세트리스트가 setlist.fm에 아직 없습니다.</p>
            )}

            {state === 'ready' && data.setlists.length > 0 && (
                <>
                    <ul>
                        {data.setlists.map(({ artist, setlist }) => (
                            <SetlistRow key={setlist.id} setlist={setlist} artistName={artist.name} />
                        ))}
                    </ul>
                    <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                        {[...sources].map(([name, url]) => (
                            <SetlistFmCredit key={name} url={url} label={`${name} setlists on setlist.fm`} />
                        ))}
                    </p>
                </>
            )}
        </section>
    )
}
