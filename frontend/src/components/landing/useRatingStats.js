import { RATING_VALUES, distributionCounts } from '../../utils/rating'
import useSongDistribution from './useSongDistribution'

// 실제 분포에 방문자 별점 하나를 더한 값(저장 안 함)
export default function useRatingStats(track, myRating) {
    const distribution = useSongDistribution(track)
    const counts = distributionCounts(distribution).map((count, index) => count + (myRating === RATING_VALUES[index] ? 1 : 0))
    const total = counts.reduce((sum, count) => sum + count, 0)
    const average = total === 0 ? null : counts.reduce((sum, count, index) => sum + count * RATING_VALUES[index], 0) / total
    return { counts, total, averageText: average === null ? '0.0' : average.toFixed(1), hasAverage: average !== null }
}
