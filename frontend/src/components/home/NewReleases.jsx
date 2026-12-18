import { useApiData } from '../../hooks/useApiData'
import ReleaseCard from '../song/ReleaseCard'
import { ErrorNotice, SectionHeader, Shelf, ShelfSkeleton } from '../ui'

const NEW_RELEASES_URL = '/api/albums/new-releases?sort=hot&type=album&page=0&size=6'

// 홈의 신보 선반. 새로 나온 앨범 화면의 기본 순서(화제순) 앞 6장. 비면 통째로 숨김
export default function NewReleases({ className = '' }) {
    const { data, state } = useApiData(NEW_RELEASES_URL)
    const items = data?.items ?? []
    if (state === 'ready' && items.length === 0) return null
    return (
        <section className={className}>
            <SectionHeader title="새로 나온 앨범" to="/new-releases" />
            {state === 'error' && <ErrorNotice>새로 나온 앨범을 불러오지 못했습니다.</ErrorNotice>}
            {state === 'loading' && <ShelfSkeleton titleLines={2} />}
            {state === 'ready' && (
                <Shelf label="새로 나온 앨범">
                    {items.map((item) => <ReleaseCard key={item.itunesCollectionId} item={item} />)}
                </Shelf>
            )}
        </section>
    )
}
