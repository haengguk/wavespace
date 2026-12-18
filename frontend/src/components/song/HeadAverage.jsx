import { RatingStars } from '../ui'
import { formatAverage } from '../../utils/rating'

// 곡·앨범·아티스트 머리의 평균 별점. 별은 0.5점 단위로 반올림한 그림이라 장식으로 두고,
// 낭독은 보이는 숫자와 같은 문구 하나만
export default function HeadAverage({ value }) {
    const average = formatAverage(value)
    return (
        <>
            <span className="sr-only">{`5점 만점에 ${average}점`}</span>
            <span aria-hidden="true" className="inline-flex"><RatingStars value={value} /></span>
            <span aria-hidden="true" className="text-headline font-bold leading-none tracking-[-0.02em] text-mb-text">{average}</span>
        </>
    )
}
