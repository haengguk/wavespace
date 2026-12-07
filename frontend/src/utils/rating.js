export const RATING_VALUES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]

export const roundToHalf = (value) => Math.round((Number(value) || 0) * 2) / 2

// 개인 평점 표기: 정수면 "4", 반이면 "4.5"
export const formatRating = (value) => {
    const rounded = roundToHalf(value)
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

// 평균 표기: 항상 소수 첫째 자리
export const formatAverage = (value) => (Number(value) || 0).toFixed(1)

// API 분포([{ rating, count }] 10칸)를 0.5점부터 5점까지의 개수 배열로 변환
export const distributionCounts = (distribution) => RATING_VALUES.map((value) => (
    Number(distribution?.find?.((bucket) => Number(bucket.rating) === value)?.count) || 0
))
