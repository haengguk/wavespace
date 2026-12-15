import { useApiData } from '../../hooks/useApiData'
import { formatAverage } from '../../utils/rating'
import { Button, ErrorNotice, RatingHistogram, SectionHeader, Skeleton } from '../ui'

// 회원 한 명의 평균과 별점 분포. 평가가 없으면 그리지 않음. 휴대폰은 평균 | 분포 한 줄, 옆 칸(lg)에서는 위아래
export default function ProfileRating({ url }) {
    const { data, state, retry } = useApiData(url)

    if (state === 'ready' && (!data || data.count === 0)) return null

    return (
        <section aria-label="평점" aria-busy={state === 'loading' || undefined}>
            <SectionHeader title="평점" className="!mb-3" />
            {state === 'loading' && <Skeleton height={150} borderRadius={8} />}
            {state === 'error' && (
                <div className="flex items-center gap-2">
                    <ErrorNotice>평점 통계를 불러오지 못했습니다.</ErrorNotice>
                    <Button variant="ghost" className="h-11 px-3" onClick={retry}>다시 시도</Button>
                </div>
            )}
            {state === 'ready' && (
                <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-6 lg:grid-cols-1">
                    <p className="pb-6 lg:pb-0">
                        <span className="text-display font-bold leading-none tracking-[-0.03em] text-mb-text">{formatAverage(data.average)}</span>
                        <span className="text-mb-text-2"> / 5</span>
                        <span className="mt-1 block text-sm text-mb-text-2">평가 {data.count}개</span>
                    </p>
                    <RatingHistogram distribution={data.distribution} unit="건" className="min-w-0 max-lg:-mt-6" />
                </div>
            )}
        </section>
    )
}
