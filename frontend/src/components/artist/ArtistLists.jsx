import ListRow from '../lists/ListRow'
import { Button, ErrorNotice, SectionHeader } from '../ui'

const TITLE = '이 아티스트가 담긴 리스트'

// 아티스트 홈의 담긴 공개 리스트. 왼쪽 열이 좁아 카드 대신 리스트 탐색과 같은 줄.
// lists는 useApiList 결과. 불러오는 동안과 하나도 없을 때는 구역째 숨김
export default function ArtistLists({ lists }) {
    const { items, state, retry } = lists
    if (state === 'loading' || (state === 'ready' && items.length === 0)) return null

    return (
        <section aria-label={TITLE}>
            <SectionHeader title={TITLE} />
            {state === 'error' ? (
                <div className="flex items-center gap-2">
                    <ErrorNotice>리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            ) : (
                <ul>
                    {items.map((list) => <ListRow key={list.id} list={list} titleAs="h3" />)}
                </ul>
            )}
        </section>
    )
}
