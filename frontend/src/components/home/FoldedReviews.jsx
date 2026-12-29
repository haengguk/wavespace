import { useCursorList } from '../../hooks/useCursorList'
import { foldedReviewsUrl } from '../../utils/foldedReviews'
import FeedReview from '../review/FeedReview'
import { Button, ErrorNotice } from '../ui'
import FeedItem from './FeedItem'
import FeedList, { FeedSkeleton } from './FeedList'
import FoldTile, { FoldTileFooter } from './FoldTile'

const PAGE_SIZE = 10

function RestReviews({ url, now, as, skeleton }) {
    const list = useCursorList(url, PAGE_SIZE)
    if (list.state === 'loading') return skeleton
    if (list.state === 'error') {
        return (
            <div className="flex items-center gap-2 pb-3">
                <ErrorNotice>나머지 리뷰를 불러오지 못했습니다.</ErrorNotice>
                <Button variant="ghost" className="h-11 px-3" onClick={list.retry}>다시 시도</Button>
            </div>
        )
    }
    return (
        <>
            <FeedList>
                {list.items.map((item) => <li key={item.activityId}><FeedItem as={as} item={item} showAuthor={false} now={now} /></li>)}
            </FeedList>
            {list.moreError && <ErrorNotice className="mt-2">더 불러오지 못했습니다. 다시 시도해 주세요.</ErrorNotice>}
            <FoldTileFooter list={list} moreLabel="리뷰 더 보기" />
        </>
    )
}

// 한 사람이 하루에 쓴 글 리뷰 가운데 마지막으로 보이는 세 번째 글(item)과, 그 아래 접어 둔 나머지(more).
// as·skeleton은 목록의 줄 모양과 불러오는 동안의 자리
export default function FoldedReviews({ item, more, now, as = FeedReview, skeleton = <FeedSkeleton /> }) {
    const { actor } = item
    const url = foldedReviewsUrl(actor.id, more)
    return (
        <>
            <div data-feed-row=""><FeedItem as={as} item={item} now={now} /></div>
            <FoldTile
                key={url}
                actor={actor}
                reviews={more.items}
                phrase="님의 다른 리뷰"
                count={`${more.count.toLocaleString()}편`}
                stateKey={url}
            >
                <RestReviews url={url} now={now} as={as} skeleton={skeleton} />
            </FoldTile>
        </>
    )
}
