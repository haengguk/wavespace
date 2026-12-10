import { useApiList } from '../../hooks/useApiList'
import { Button, ErrorNotice, Skeleton } from '../ui'
import ListCard from './ListCard'

// 이 곡·앨범이 담긴 공개 리스트(최대 3개). 없으면 섹션을 통째로 숨김.
// url이 없으면(곡이 아직 저장되지 않음) 아무것도 그리지 않음. 곡·앨범이 바뀌면 부모가 key로 새로 마운트.
export default function RelatedLists({ url, heading, className = 'mt-8' }) {
    const { items, state, retry } = useApiList(url)

    if (!url) return null
    if (state === 'ready' && items.length === 0) return null

    return (
        <section className={className} aria-labelledby="related-lists-title">
            <h2 id="related-lists-title" className="mb-4 text-headline-sm font-bold tracking-[-0.02em] text-mb-text">{heading}</h2>
            {state === 'loading' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
                    <Skeleton height={176} borderRadius={8} />
                </div>
            )}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>리스트를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && (
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((list) => (
                        <li key={list.id} className="min-w-0"><ListCard list={list} owner={list.owner} /></li>
                    ))}
                </ul>
            )}
        </section>
    )
}
