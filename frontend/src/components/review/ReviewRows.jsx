import FeedList, { FeedSkeleton } from '../home/FeedList'
import FeedReview from './FeedReview'

// 곡·앨범·아티스트 화면의 세로 리뷰 목록. 대상이 이미 화면에 있어 곡·앨범 행을 뺀 줄로 보임.
// listRef는 방금 쓴 리뷰가 열리며 나타나게 하는 useEnterRow의 목록.
// myReview는 정렬과 상관없이 맨 앞. reviewProps(review)는 그 리뷰의 FeedReview 속성
export default function ReviewRows({ myReview = null, reviews, reviewProps, loading = false, rowClassName, listRef }) {
    const rows = myReview ? [myReview, ...reviews] : reviews
    return (
        <>
            {rows.length > 0 && (
                <FeedList ref={listRef}>
                    {rows.map((review, index) => (
                        <li key={review.id} data-row={review.id} className={rowClassName?.(index)}>
                            <FeedReview showSubject={false} {...reviewProps(review)} />
                        </li>
                    ))}
                </FeedList>
            )}
            {loading && <FeedSkeleton showSubject={false} className={rows.length > 0 ? '!border-t-0' : ''} />}
        </>
    )
}
